import request from '@/utils/request'
import { getRouter } from '@/router/registry'
import { getRequestOrgId } from '@/utils/requestOrg'
import {
  assetRequestsUrl,
  getWorkspacePerms,
  PERSONAL_WORKSPACE_REF,
  resolveRouteWorkspace,
  resolveWorkspaceRef,
  responseCount,
  routeWorkspaceRef,
  sortWorkspaces,
  workspaceLookupResult,
  workspaceLookupStatus
} from '@/utils/jms/opsWorkspace'

export const MY_WORKSPACES_URL = '/api/v1/workspaces/my-workspaces/'

let loading = null
let countingApprovals = null

// The workspace of a page comes from its route. The store only caches the user's
// workspaces of the organization, to show names and the actions the user may take.
const state = {
  // Organization the cached list belongs to; `null` until the first load.
  orgId: null,
  workspaces: [],
  loaded: false,
  // A workspace opened by id that is not in the joined list: `{ ref, status, workspace }`
  // with status `loading`, `found`, `missing` (404/403) or `error`.
  lookup: null,
  // The workspace last opened, offered first when copying templates from the market.
  lastRef: '',
  // Pending asset requests the user may approve in the organization; `null` until loaded.
  approvalCount: null
}

function currentRoute() {
  return getRouter()?.currentRoute?.value
}

function requestOrgId(rootGetters) {
  // Links from notifications name their organization with `?oid=`.
  return getRequestOrgId(currentRoute(), rootGetters.currentOrg?.id || '') || ''
}

const getters = {
  workspaces: (state) => state.workspaces,
  loaded: (state) => state.loaded,
  lastRef: (state) => state.lastRef,
  lookup: (state) => state.lookup,
  approvalCount: (state) => state.approvalCount,
  // `workspaceId` of the current workspace page; null outside workspaces.
  routeRef: () => routeWorkspaceRef(currentRoute()),
  // The workspace of the current page (the personal one outside workspaces), or null
  // when the route names a workspace the user cannot see.
  current: (state, getters) =>
    resolveRouteWorkspace(state.workspaces, getters.routeRef, state.lookup?.workspace),
  perms: (state, getters) => getWorkspacePerms(getters.current)
}

const mutations = {
  SET_ORG(state, orgId) {
    state.orgId = orgId
    state.workspaces = []
    state.loaded = false
    state.lookup = null
    state.approvalCount = null
  },
  SET_LOOKUP(state, lookup) {
    state.lookup = lookup
  },
  SET_WORKSPACES(state, workspaces) {
    state.workspaces = sortWorkspaces(workspaces)
  },
  SET_LOADED(state, loaded) {
    state.loaded = loaded
  },
  SET_LAST_REF(state, ref) {
    state.lastRef = ref || ''
  },
  SET_APPROVAL_COUNT(state, count) {
    state.approvalCount = count
  }
}

function syncOrg({ state, commit, rootGetters }) {
  const orgId = requestOrgId(rootGetters)
  if (state.orgId !== orgId) commit('SET_ORG', orgId)
}

const actions = {
  load(context, { force = false } = {}) {
    const { state, commit } = context
    syncOrg(context)
    if (state.loaded && !force) return Promise.resolve(state.workspaces)
    if (loading && !force) return loading
    const orgId = state.orgId
    const promise = request
      .get(MY_WORKSPACES_URL, { workspace: false, headers: orgId ? { 'X-JMS-ORG': orgId } : {} })
      .then((data) => (Array.isArray(data) ? data : data?.results || []))
      .catch(() => [])
      .then((workspaces) => {
        if (state.orgId !== orgId) return state.workspaces
        commit('SET_WORKSPACES', workspaces)
        commit('SET_LOADED', true)
        return state.workspaces
      })
      .finally(() => {
        if (loading === promise) loading = null
      })
    loading = promise
    return promise
  },
  // Counted for the approvals tab of the home; the endpoint ignores the workspace header.
  loadApprovalCount(context, { force = false } = {}) {
    const { state, commit } = context
    syncOrg(context)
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
  // Open a workspace the user did not join: the retrieve API also returns team workspaces
  // of the organization that administrators may view, with their override in `my_actions`.
  lookup(context, { ref, force = false } = {}) {
    const { state, commit } = context
    syncOrg(context)
    if (!ref || ref === PERSONAL_WORKSPACE_REF || resolveWorkspaceRef(state.workspaces, ref)) {
      return Promise.resolve(null)
    }
    const same = state.lookup?.ref === ref
    if (same && !force && state.lookup.status !== 'error') {
      return Promise.resolve(state.lookup.workspace)
    }
    const orgId = state.orgId
    // A forced check keeps showing the workspace until it is known to be gone.
    if (!same || !force) commit('SET_LOOKUP', { ref, status: 'loading', workspace: null })
    return request
      .get(`${MY_WORKSPACES_URL}${ref}/`, {
        workspace: false,
        disableFlashErrorMsg: true,
        skipWorkspaceCheck: true
      })
      .then((workspace) => workspaceLookupResult(ref, workspace))
      .catch((error) => ({ ref, status: workspaceLookupStatus(error), workspace: null }))
      .then((lookup) => {
        const current = state.orgId === orgId && state.lookup?.ref === ref
        // A failed recheck (network, 5xx) leaves the open workspace as it is.
        const keep = force && same && lookup.status === 'error'
        if (current && !keep) commit('SET_LOOKUP', lookup)
        return state.lookup?.workspace || null
      })
  },
  setLastRef({ commit }, ref) {
    commit('SET_LAST_REF', ref)
  },
  // After a 404 for a request in a team workspace: reload the list, so a workspace the
  // user left or that was deleted shows as unavailable.
  revalidate({ state, dispatch }) {
    // A workspace opened by id is fetched again too.
    if (state.lookup?.ref) dispatch('lookup', { ref: state.lookup.ref, force: true })
    if (loading) return loading
    return dispatch('load', { force: true })
  }
}

export default {
  namespaced: true,
  state,
  getters,
  mutations,
  actions
}
