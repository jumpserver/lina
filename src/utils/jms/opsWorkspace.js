// Job center workspaces: routes, request header and capabilities.
// Kept free of app imports so it can be unit tested with the Node test runner.

export const WORKSPACE_HEADER = 'X-JMS-WORKSPACE'
export const WORKSPACE_ACTIONS = ['view', 'run', 'edit', 'stop', 'manage']

// The job center home lists the workspaces; each workspace has its pages under
// `/workbench/ops/w/:workspaceId/`. `personal` names the user's own personal workspace.
export const JOB_CENTER_PATH = '/workbench/ops'
export const WORKSPACE_PATH_PREFIX = `${JOB_CENTER_PATH}/w/`
export const PERSONAL_WORKSPACE_REF = 'personal'

// Job center APIs, and the workspaces APIs that resolve the request workspace from the header
// (e.g. pool-assets/ and my-workspaces/current/).
const WORKSPACE_SCOPED_API_PATTERN = /\/api\/v1\/(ops|workspaces)\//

export function isTeamWorkspace(workspace) {
  const type = workspace?.type?.value ?? workspace?.type
  return type === 'team'
}

export function isWorkspaceScopedUrl(url) {
  return typeof url === 'string' && WORKSPACE_SCOPED_API_PATTERN.test(url)
}

// How a workspace is named in job center URLs.
export function workspaceRef(workspace) {
  return isTeamWorkspace(workspace) ? workspace.id : PERSONAL_WORKSPACE_REF
}

// The workspace a page works in: the `workspaceId` of `/workbench/ops/w/` routes, else null.
export function routeWorkspaceRef(route) {
  const path = route?.path
  if (typeof path !== 'string' || !path.startsWith(WORKSPACE_PATH_PREFIX)) return null
  const ref = route.params?.workspaceId
  return typeof ref === 'string' && ref ? ref : null
}

/**
 * The `X-JMS-WORKSPACE` value for requests made on a route: the workspace id of
 * workspace pages, '' for the `personal` alias (no header means the personal
 * workspace) and null elsewhere, so other pages never run in a team workspace.
 */
export function workspaceHeaderForRoute(route) {
  const ref = routeWorkspaceRef(route)
  if (ref === null) return null
  return ref === PERSONAL_WORKSPACE_REF ? '' : ref
}

// Request config naming a workspace explicitly, whatever page the request is made on.
export function workspaceRequestConfig(ref, config = {}) {
  if (!ref || ref === PERSONAL_WORKSPACE_REF) return { ...config, workspace: false }
  return { ...config, headers: { ...config.headers, [WORKSPACE_HEADER]: ref } }
}

// Used until the workspace list loads. The backend gives users every action in their
// personal workspace.
export const PERSONAL_WORKSPACE_PLACEHOLDER = Object.freeze({
  id: '',
  name: '',
  type: { value: 'personal' },
  my_role: { value: 'owner' },
  my_actions: WORKSPACE_ACTIONS,
  capabilities: { ops: { quick_run: true } },
  settings: {}
})

// The workspace a ref names in the user's workspace list: `personal` (or nothing) is the
// personal workspace, an id any listed workspace. Null when the id is not listed.
export function resolveWorkspaceRef(workspaces, ref) {
  const list = Array.isArray(workspaces) ? workspaces : []
  if (!ref || ref === PERSONAL_WORKSPACE_REF) {
    return list.find((item) => !isTeamWorkspace(item)) || PERSONAL_WORKSPACE_PLACEHOLDER
  }
  return list.find((item) => item?.id === ref) || null
}

/**
 * The workspace of a route: from the user's joined workspaces, else the one fetched by
 * id (organization administrators may open team workspaces they did not join).
 */
export function resolveRouteWorkspace(workspaces, ref, fetched) {
  const listed = resolveWorkspaceRef(workspaces, ref)
  if (listed) return listed
  return ref && fetched?.id === ref ? fetched : null
}

// A workspace fetched by id because it is not in the joined list. Only team workspaces
// count: another user's personal workspace is never opened.
export function workspaceLookupResult(ref, workspace) {
  const found = Boolean(ref) && workspace?.id === ref && isTeamWorkspace(workspace)
  return found ? { ref, status: 'found', workspace } : { ref, status: 'missing', workspace: null }
}

// How fetching such a workspace failed: only a 404 or a 403 means the user cannot open
// it; anything else may be retried.
export function workspaceLookupStatus(error) {
  const status = error?.response?.status
  return status === 404 || status === 403 ? 'missing' : 'error'
}

function getHeader(headers, name) {
  if (!headers) return undefined
  return typeof headers.get === 'function' ? headers.get(name) : headers[name]
}

function deleteHeader(headers, name) {
  if (!headers) return
  if (typeof headers.delete === 'function') headers.delete(name)
  else delete headers[name]
}

export function hasWorkspaceHeader(config) {
  return Boolean(getHeader(config?.headers, WORKSPACE_HEADER))
}

/**
 * Send the workspace with job center requests.
 *
 * - `config.workspace === false` sends no workspace (the personal workspace), e.g. to
 *   list the requester's own authorized accounts for an asset request.
 * - An explicit header wins over `workspaceId`.
 * - Without `workspaceId` (the personal workspace, pages outside the job center)
 *   no header is sent.
 */
export function applyWorkspaceHeader(config, workspaceId) {
  if (!config) return config
  config.headers = config.headers || {}
  if (config.workspace === false) {
    deleteHeader(config.headers, WORKSPACE_HEADER)
    return config
  }
  if (getHeader(config.headers, WORKSPACE_HEADER) || !workspaceId) return config
  if (!isWorkspaceScopedUrl(config.url)) return config
  config.headers[WORKSPACE_HEADER] = workspaceId
  return config
}

// A 404 for a request scoped to a team workspace may mean the workspace went away.
export function mayBeMissingWorkspace(error) {
  return error?.response?.status === 404 && hasWorkspaceHeader(error.config)
}

export function sortWorkspaces(workspaces) {
  const list = Array.isArray(workspaces) ? [...workspaces] : []
  return list.sort((a, b) => {
    const teamA = isTeamWorkspace(a)
    const teamB = isTeamWorkspace(b)
    if (teamA !== teamB) return teamA ? 1 : -1
    return String(a?.name || '').localeCompare(String(b?.name || ''))
  })
}

/**
 * What the current user may do in a workspace, as computed by the backend:
 * `my_actions` covers workspace roles and the organization administrator override,
 * and `capabilities.ops.quick_run` whether ad hoc commands and file uploads are allowed.
 */
export function getWorkspacePerms(workspace) {
  const isTeam = isTeamWorkspace(workspace)
  const list = Array.isArray(workspace?.my_actions) ? workspace.my_actions : []
  const actions = new Set(list.map((item) => item?.value ?? item))
  return {
    role: workspace?.my_role?.value || '',
    isTeam,
    isPersonal: !isTeam,
    actions: WORKSPACE_ACTIONS.filter((action) => actions.has(action)),
    view: actions.has('view'),
    run: actions.has('run'),
    edit: actions.has('edit'),
    stop: actions.has('stop'),
    manage: actions.has('manage'),
    quickRun: Boolean(workspace?.capabilities?.ops?.quick_run)
  }
}

// Users or user groups of the workspace organization that managers can add as members.
export function memberCandidatesUrl(workspaceId, type = 'user') {
  const query = new URLSearchParams({ type })
  return `/api/v1/workspaces/my-workspaces/${workspaceId}/member-candidates/?${query}`
}

export function isUserInList(users, userId) {
  if (!userId || !Array.isArray(users)) return false
  return users.some((user) => (user?.id ?? user) === userId)
}

export const ASSET_REQUESTS_URL = '/api/v1/workspaces/asset-requests/'
export const APPROVE_PERM = 'workspaces.approve_workspaceassetrequest'

// Workspace settings are namespaced by feature; the job center owns `settings.ops`.
export function opsSettings(workspace) {
  return workspace?.settings?.ops || {}
}

// Partial settings for PATCH; the backend merges each feature section.
export function opsSettingsPatch(values) {
  return { ops: { ...values } }
}

/**
 * Asset request list URL. `approvable` lists the pending requests the current user
 * may approve (in the current organization); the other filters are ignored with it.
 */
export function assetRequestsUrl({ workspaceId, applicantId, status, approvable, limit } = {}) {
  const query = new URLSearchParams()
  if (approvable) {
    query.set('approvable', '1')
  } else {
    if (workspaceId) query.set('workspace', workspaceId)
    if (applicantId) query.set('applicant', applicantId)
    if (status) query.set('status', status)
  }
  if (limit) query.set('limit', String(limit))
  const search = query.toString()
  return search ? `${ASSET_REQUESTS_URL}?${search}` : ASSET_REQUESTS_URL
}

// Total of a list response, paginated (`{ count }`) or not (an array).
export function responseCount(data) {
  if (Array.isArray(data)) return data.length
  const count = Number(data?.count)
  return Number.isFinite(count) ? count : 0
}

// Approvers with the RBAC permission always see the approvals page; workspace approvers
// see it while they have requests to process.
export function shouldShowApprovals({ hasPerm, count }) {
  return Boolean(hasPerm) || Number(count) > 0
}

// Tabs of the job center home, selected by `?tab=`.
export const HOME_TABS = Object.freeze({
  workspaces: 'workspaces',
  library: 'library',
  approvals: 'approvals'
})

// Former `/workbench/ops/<tail>` pages. All jobs and templates created before workspaces
// were migrated to personal workspaces, so the workspace pages open the personal one.
const LEGACY_HOME_TABS = [HOME_TABS.library, HOME_TABS.approvals]
const LEGACY_RENAMED_TAILS = { adhoc: 'quick-job', workspace: 'settings' }

export function legacyJobCenterLocation(to) {
  const path = String(to?.path || '')
  const base = `${JOB_CENTER_PATH}/`
  const tail = path.startsWith(base) ? path.slice(base.length).replace(/\/+$/, '') : ''
  const [head, ...rest] = tail.split('/')
  const query = { ...to?.query }
  const hash = to?.hash || ''
  if (!head) return { path: JOB_CENTER_PATH, query, hash }
  if (LEGACY_HOME_TABS.includes(head)) {
    return { path: JOB_CENTER_PATH, query: { ...query, tab: head }, hash }
  }
  const mapped = [LEGACY_RENAMED_TAILS[head] || head, ...rest].join('/')
  return { path: `${WORKSPACE_PATH_PREFIX}${PERSONAL_WORKSPACE_REF}/${mapped}`, query, hash }
}
