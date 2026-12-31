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
  workspacePath,
  workspaceRef,
  workspaceSlug,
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
  return (
    getRequestOrgId(route, route?.meta?.workspaceOrg?.id || rootGetters.currentOrg?.id || '') || ''
  )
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
  loading = null
  countingApprovals = null
  const saved = normalizeWorkspaceRef(preferenceStorage.getItem(storageKey(rootState, orgId)))
  commit('SET_ORG', { orgId, ref: saved || PERSONAL_WORKSPACE_REF })
}

function select({ state, commit, rootState }, ref) {
  commit('SET_CURRENT_REF', ref)
  preferenceStorage.setItem(storageKey(rootState, state.orgId), ref)
}

// A root-organization view may contain several teams with the same slug.
// Never resolve an ambiguous link by taking the first result from the joined list.
async function resolveSlug({ state }, slug, orgId, isRoot) {
  if (slug === PERSONAL_WORKSPACE_REF) return resolveWorkspaceRef(state.workspaces, slug)
  if (typeof slug !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return null
  if (orgId && typeof orgId !== 'string') return null
  if (!isRoot || orgId) {
    const cached = [...state.workspaces, state.lookup?.workspace].find(
      (space) => space?.slug === slug && (!orgId || space.org_id === orgId)
    )
    if (cached) return cached
  }
  try {
    return await request.get(`${MY_WORKSPACES_URL}by-slug/${slug}/`, {
      params: orgId ? { org_id: orgId } : {},
      headers: { 'X-JMS-ORG': state.orgId },
      workspace: false,
      disableFlashErrorMsg: true,
      skipWorkspaceCheck: true
    })
  } catch (error) {
    if (workspaceLookupStatus(error) === 'missing') return null
    throw error
  }
}

const actions = {
  load(context, { force = false, route } = {}) {
    const { state, commit } = context
    syncOrg(context, route)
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
  lookup(context, { ref, force = false, route } = {}) {
    const { state, commit } = context
    syncOrg(context, route)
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
        headers: { 'X-JMS-ORG': orgId },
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
    await dispatch('load', { route })
    const ref = state.currentRef
    if (ref === PERSONAL_WORKSPACE_REF || resolveWorkspaceRef(state.workspaces, ref)) return true
    await dispatch('lookup', { ref, route })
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
  // Resolve the destination before switching. A later guard can still cancel this navigation.
  async enter(context, { to, from }) {
    const { state, rootGetters, dispatch } = context
    // Preserve the organization of a deep link on named child routes too.
    if (to.meta.sectionNav && from?.meta?.sectionNav && from.query?.oid && !to.query.oid) {
      return { path: to.path, query: { ...to.query, oid: from.query.oid }, hash: to.hash }
    }
    syncOrg(context, to)
    const linked = workspaceFromLocation(to)
    if (!to.meta.sectionNav) {
      await dispatch('ensure', { route: to })
      return linked?.location || true
    }
    const orgId = state.orgId
    await dispatch('load', { route: to })
    if (state.orgId !== orgId) return false
    const isRoot = to.meta.workspaceOrg?.is_root ?? rootGetters.currentOrgIsRoot
    const slug = to.params?.workspaceSlug
    const query = { ...(linked?.location.query || to.query) }
    let space
    if (to.name === 'QuickRunWorkspace') {
      // Only the unscoped shortcut picks a default. Never redirect an explicit team to another one.
      const eligible = isRoot
        ? []
        : state.workspaces.filter((item) => getWorkspacePerms(item).quickRun)
      if (slug) space = eligible.find((item) => workspaceSlug(item) === slug)
      else if (linked) space = eligible.find((item) => workspaceRef(item) === linked.ref)
      else {
        space =
          eligible.find((item) => workspaceRef(item) === PERSONAL_WORKSPACE_REF) || eligible[0]
      }
      if (!space) {
        message.warning(i18n.global.t('OpsWorkspace.QuickRunNotAllowed'))
        return { name: 'JobConsoleOverview', query: { oid: query.oid } }
      }
    } else if (slug) {
      space = await resolveSlug(context, slug, query.workspace_org, isRoot)
    } else {
      // Old notifications, drawers and named routes still use the UUID query or current context.
      const ref = linked ? linked.ref : state.currentRef
      if (ref) {
        space = resolveCurrentWorkspace(state.workspaces, ref, state.lookup?.workspace)
        if (!space) space = await dispatch('lookup', { ref, route: to })
        if (space && workspaceRef(space) !== ref) space = null
      }
    }
    if (state.orgId !== orgId) return false
    if (!space || !workspaceSlug(space)) {
      message.warning(i18n.global.t('OpsWorkspace.Unavailable'))
      return { name: 'JobConsoleOverview', query: { oid: query.oid } }
    }
    const org = isRoot && space.org_id ? space.org_id : undefined
    if (org) query.workspace_org = org
    else delete query.workspace_org
    if (!slug || linked || to.query.workspace_org !== org) {
      return {
        path: slug ? to.path : workspacePath(to.path, workspaceSlug(space)),
        query,
        hash: to.hash
      }
    }
    to.meta.workspaceRef = workspaceRef(space)
    to.meta.resolvedWorkspace = space
    return true
  },
  activate(context, { workspaceRef: ref, resolvedWorkspace: space }) {
    if (!resolveWorkspaceRef(context.state.workspaces, ref)) {
      context.commit('SET_LOOKUP', workspaceLookupResult(ref, space))
    }
    if (ref !== context.state.currentRef) select(context, ref)
  },
  switchTo(_context, { ref, path } = {}) {
    const target = normalizeWorkspaceRef(ref)
    if (!target) return
    const route = currentRoute()
    return getRouter().push({
      path: workspaceSwitchPath(path || route?.path, target),
      query: { workspace: target, oid: route?.query?.oid }
    })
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
      return dispatch('switchTo', { ref: PERSONAL_WORKSPACE_REF })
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
