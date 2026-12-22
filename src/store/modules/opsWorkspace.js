import i18n from '@/i18n/i18n'
import request from '@/utils/request'
import { message } from '@/utils/vue/message'
import {
  assetRequestsUrl,
  getStoredWorkspaceId,
  getWorkspacePerms,
  isTeamWorkspace,
  resolveCurrentWorkspace,
  responseCount,
  sortWorkspaces,
  storeWorkspaceId
} from '@/utils/jms/opsWorkspace'

export const MY_WORKSPACES_URL = '/api/v1/ops/my-workspaces/'

let loading = null
let verifying = null
let countingApprovals = null

const state = {
  // Organization the selection belongs to; `null` until the first load.
  orgId: null,
  // Selected team workspace. Empty means the personal workspace (no header).
  currentId: '',
  workspaces: [],
  loaded: false,
  // Bumped whenever the selection changes so job center pages reload their data.
  version: 0,
  // Pending asset requests the user may approve in the organization; `null` until loaded.
  approvalCount: null
}

const getters = {
  workspaces: (state) => state.workspaces,
  current: (state) => resolveCurrentWorkspace(state.workspaces, state.currentId),
  perms: (state, getters) => getWorkspacePerms(getters.current),
  loaded: (state) => state.loaded,
  version: (state) => state.version,
  approvalCount: (state) => state.approvalCount,
  // Read before the first load too, so requests of a reloaded page keep the selection.
  headerId: (state, getters, rootState, rootGetters) => {
    const orgId = rootGetters.currentOrg?.id || ''
    return state.orgId === orgId ? state.currentId : getStoredWorkspaceId(orgId)
  }
}

const mutations = {
  SET_CONTEXT(state, { orgId, currentId }) {
    state.orgId = orgId
    state.currentId = currentId
    state.workspaces = []
    state.loaded = false
    state.approvalCount = null
  },
  SET_WORKSPACES(state, workspaces) {
    state.workspaces = sortWorkspaces(workspaces)
  },
  SET_LOADED(state, loaded) {
    state.loaded = loaded
  },
  SET_CURRENT(state, currentId) {
    state.currentId = currentId
    storeWorkspaceId(state.orgId, currentId)
  },
  SET_APPROVAL_COUNT(state, count) {
    state.approvalCount = count
  },
  BUMP_VERSION(state) {
    state.version += 1
  }
}

function syncContext({ state, commit, rootGetters }) {
  const orgId = rootGetters.currentOrg?.id || ''
  if (state.orgId !== orgId) {
    commit('SET_CONTEXT', { orgId, currentId: getStoredWorkspaceId(orgId) })
  }
}

const actions = {
  load(context, { force = false } = {}) {
    const { state, commit } = context
    syncContext(context)
    if (state.loaded && !force) return Promise.resolve(state.workspaces)
    if (loading && !force) return loading
    const orgId = state.orgId
    const promise = request
      .get(MY_WORKSPACES_URL, { workspace: false })
      .then((data) => (Array.isArray(data) ? data : data?.results || []))
      .catch(() => [])
      .then((workspaces) => {
        if (state.orgId !== orgId) return state.workspaces
        commit('SET_WORKSPACES', workspaces)
        const exists = workspaces.some((w) => w.id === state.currentId && isTeamWorkspace(w))
        // A stale selection (left the workspace, deleted, other user) falls back to personal.
        if (state.currentId && !exists) commit('SET_CURRENT', '')
        commit('SET_LOADED', true)
        return state.workspaces
      })
      .finally(() => {
        if (loading === promise) loading = null
      })
    loading = promise
    return promise
  },
  // Counted for the approvals menu entry; the endpoint ignores the workspace header.
  loadApprovalCount(context, { force = false } = {}) {
    const { state, commit } = context
    syncContext(context)
    if (state.approvalCount !== null && !force) return Promise.resolve(state.approvalCount)
    if (countingApprovals && !force) return countingApprovals
    const orgId = state.orgId
    const promise = request
      .get(assetRequestsUrl({ approvable: true, limit: 1 }), {
        workspace: false,
        disableFlashErrorMsg: true
      })
      .then(responseCount)
      .catch(() => 0)
      .then((count) => {
        if (state.orgId === orgId) commit('SET_APPROVAL_COUNT', count)
        return count
      })
      .finally(() => {
        if (countingApprovals === promise) countingApprovals = null
      })
    countingApprovals = promise
    return promise
  },
  switch(context, workspaceId) {
    const { state, commit } = context
    syncContext(context)
    const target = state.workspaces.find((w) => w.id === workspaceId)
    const teamId = target && isTeamWorkspace(target) ? target.id : ''
    if (teamId === state.currentId) return
    commit('SET_CURRENT', teamId)
    commit('BUMP_VERSION')
  },
  reset(context) {
    const { state, commit } = context
    if (!state.currentId) return
    commit('SET_CURRENT', '')
    commit('BUMP_VERSION')
  },
  // Called after a 404 for a team workspace request: confirm the workspace is gone.
  verify({ state, dispatch }) {
    if (!state.currentId || verifying) return verifying
    verifying = request
      .get(`${MY_WORKSPACES_URL}current/`, {
        disableFlashErrorMsg: true,
        skipWorkspaceCheck: true
      })
      .then(() => false)
      .catch(async (error) => {
        if (error?.response?.status !== 404) return false
        await dispatch('reset')
        await dispatch('load', { force: true })
        message({ message: i18n.t('OpsWorkspace.FallbackToPersonal'), type: 'warning' })
        return true
      })
      .finally(() => {
        verifying = null
      })
    return verifying
  }
}

export default {
  namespaced: true,
  state,
  getters,
  mutations,
  actions
}
