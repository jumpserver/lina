import request from '@/utils/request'
import i18n from '@/i18n/i18n'
import { getRouter } from '@/router/registry'
import { getRequestOrgId } from '@/utils/requestOrg'
import { preferenceStorage } from '@/utils/storage'
import { message } from '@/utils/vue/message'
import {
  assetRequestsUrl,
  getWorkspacePerms,
  normalizeWorkspaceRef,
  PERSONAL_WORKSPACE_REF,
  resolveCurrentWorkspace,
  resolveWorkspaceRef,
  responseCount,
  sortWorkspaces,
  workspaceFromLocation,
  workspaceLookupResult,
  workspaceLookupStatus,
  workspaceStorageKey,
  workspaceSwitchPath
} from '@/utils/jms/opsWorkspace'

export const MY_WORKSPACES_URL = '/api/v1/workspaces/my-workspaces/'

let loading = null
let countingApprovals = null

// The workspace of the job console, chosen like the organization: kept per user and
// organization, and sent with the requests of job console pages.
const state = {
  // Organization the cached list and the selection belong to; `null` until the first load.
  orgId: null,
  // `personal` or the id of a team workspace.
  currentRef: PERSONAL_WORKSPACE_REF,
  workspaces: [],
  loaded: false,
  // A workspace opened by id that is not in the joined list: `{ ref, status, workspace }`
  // with status `loading`, `found`, `missing` (404/403) or `error`.
  lookup: null,
  // Pending asset requests the user may approve in the organization; `null` until loaded.
  approvalCount: null
}

function currentRoute() {
  return getRouter()?.currentRoute?.value
}

function requestOrgId(rootGetters, route = currentRoute()) {
  // Links from notifications name their organization with `?oid=`.
  return getRequestOrgId(route, rootGetters.currentOrg?.id || '') || ''
}

function storageKey(rootState, orgId) {
  return workspaceStorageKey(rootState.users?.profile?.id, orgId)
}

const getters = {
  workspaces: (state) => state.workspaces,
  loaded: (state) => state.loaded,
  currentRef: (state) => state.currentRef,
  lookup: (state) => state.lookup,
  approvalCount: (state) => state.approvalCount,
  // The current workspace, or null while a team workspace that is not listed is looked up
  // (or when the user cannot open it).
  current: (state) =>
    resolveCurrentWorkspace(state.workspaces, state.currentRef, state.lookup?.workspace),
  perms: (state, getters) => getWorkspacePerms(getters.current),
  // Pages shared with other views (file transfer in the workbench) run in the personal
  // workspace there.
  personalPerms: (state) =>
    getWorkspacePerms(resolveWorkspaceRef(state.workspaces, PERSONAL_WORKSPACE_REF))
}

const mutations = {
  SET_ORG(state, { orgId, ref }) {
    state.orgId = orgId
    state.currentRef = ref
    state.workspaces = []
    state.loaded = false
    state.lookup = null
    state.approvalCount = null
  },
  SET_CURRENT_REF(state, ref) {
    state.currentRef = ref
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
  SET_APPROVAL_COUNT(state, count) {
    state.approvalCount = count
  }
}

function syncOrg({ state, commit, rootState, rootGetters }, route) {
  const orgId = requestOrgId(rootGetters, route)
  if (state.orgId === orgId) return
  const saved = normalizeWorkspaceRef(preferenceStorage.getItem(storageKey(rootState, orgId)))
  commit('SET_ORG', { orgId, ref: saved || PERSONAL_WORKSPACE_REF })
}

function select({ state, commit, rootState }, ref) {
  commit('SET_CURRENT_REF', ref)
  preferenceStorage.setItem(storageKey(rootState, state.orgId), ref)
}

function reloadAt(path) {
  // Like switching organizations: pages and their polling never cross workspaces.
  location.hash = `#${path}`
  setTimeout(() => location.reload(), 300)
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
      .then((data) => {
        const workspaces = Array.isArray(data) ? data : data?.results
        if (!Array.isArray(workspaces) || state.orgId !== orgId || loading !== promise) return null
        commit('SET_WORKSPACES', workspaces)
        commit('SET_LOADED', true)
        return state.workspaces
      })
      // A failed refresh cannot establish that the selected team disappeared.
      .catch(() => null)
      .finally(() => {
        if (loading === promise) loading = null
      })
    loading = promise
    return promise
  },
  // Counted for the approvals menu; the endpoint ignores the workspace header.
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
        const keep = force && same && state.lookup?.workspace && lookup.status === 'error'
        if (current && !keep) commit('SET_LOOKUP', lookup)
        return state.lookup?.workspace || null
      })
  },
  /**
   * Make sure the current workspace can be opened before a job console page loads: the
   * list is loaded, a team workspace that is not listed is looked up, and one the user
   * cannot open (deleted, left, another organization) falls back to the personal one.
   */
  async ensure(context, { route } = {}) {
    const { state, dispatch } = context
    syncOrg(context, route)
    await dispatch('load')
    const ref = state.currentRef
    if (ref === PERSONAL_WORKSPACE_REF || resolveWorkspaceRef(state.workspaces, ref)) return true
    await dispatch('lookup', { ref })
    if (
      state.currentRef === ref &&
      state.lookup?.ref === ref &&
      state.lookup.status === 'missing'
    ) {
      message.warning(i18n.global.t('OpsWorkspace.UnavailableSwitched'))
      select(context, PERSONAL_WORKSPACE_REF)
    }
    return true
  },
  /**
   * The router guard of job console pages. `?workspace=` selects that workspace and is
   * removed from the URL; switching while the app already shows pages reloads them.
   */
  async enter(context, { to, from }) {
    const { state, dispatch } = context
    syncOrg(context, to)
    const linked = workspaceFromLocation(to)
    const changed = Boolean(linked?.ref) && linked.ref !== state.currentRef
    if (changed) select(context, linked.ref)
    await dispatch('ensure', { route: to })
    if (!linked) return true
    // Collection pages have no workspace-bound cache. The section layout mounts
    // a fresh router view, so entering a job keeps the collection in browser history.
    if (from?.meta?.joined && to.meta?.sectionNav) {
      if (linked.ref && state.currentRef !== linked.ref) return false
      return { ...linked.location, replace: false }
    }
    if (changed && from?.matched?.length) {
      reloadAt(getRouter().resolve(linked.location).fullPath)
      return false
    }
    return linked.location
  },
  // The workspace switcher: select and reload the current page (or `path`) without its records.
  switchTo(context, { ref, path } = {}) {
    const target = normalizeWorkspaceRef(ref)
    if (!target) return
    select(context, target)
    reloadAt(workspaceSwitchPath(path || currentRoute()?.path, target))
  },
  // After a 404 for a request in a team workspace: reload the list; a workspace the user
  // left or that was deleted is replaced by the personal one.
  async revalidate(context) {
    const { state, dispatch } = context
    const ref = state.currentRef
    if (ref === PERSONAL_WORKSPACE_REF) return
    const orgId = state.orgId
    const list = await (loading || dispatch('load', { force: true }))
    if (
      !list ||
      state.orgId !== orgId ||
      state.currentRef !== ref ||
      resolveWorkspaceRef(list, ref)
    ) {
      return
    }
    // The joined list omits teams an administrator can open by id. Confirm a 403/404.
    await dispatch('lookup', { ref, force: true })
    if (
      state.orgId === orgId &&
      state.currentRef === ref &&
      state.lookup?.ref === ref &&
      state.lookup.status === 'missing'
    ) {
      message.warning(i18n.global.t('OpsWorkspace.UnavailableSwitched'))
      dispatch('switchTo', { ref: PERSONAL_WORKSPACE_REF })
    }
  }
}

export default {
  namespaced: true,
  state,
  getters,
  mutations,
  actions
}
