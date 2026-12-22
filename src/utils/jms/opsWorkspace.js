// Job center workspaces: request header, persisted selection and capabilities.
// Kept free of app imports so it can be unit tested with the Node test runner.

export const WORKSPACE_HEADER = 'X-JMS-WORKSPACE'
export const WORKSPACE_ACTIONS = ['view', 'run', 'edit', 'stop', 'manage']

const STORAGE_PREFIX = 'jms_ops_workspace:'
const OPS_API_PATTERN = /\/api\/v1\/ops\//

function getStorage() {
  try {
    return globalThis.localStorage || null
  } catch {
    // Browsers can deny access to the storage object itself.
    return null
  }
}

// The selection is remembered per organization: team workspaces never span organizations.
export function getStoredWorkspaceId(orgId) {
  try {
    return getStorage()?.getItem(STORAGE_PREFIX + (orgId || '')) || ''
  } catch {
    return ''
  }
}

export function storeWorkspaceId(orgId, workspaceId) {
  try {
    const storage = getStorage()
    const key = STORAGE_PREFIX + (orgId || '')
    if (workspaceId) storage?.setItem(key, workspaceId)
    else storage?.removeItem(key)
  } catch {
    // The selection stays in memory when storage is unavailable.
  }
}

export function isTeamWorkspace(workspace) {
  const type = workspace?.type?.value ?? workspace?.type
  return type === 'team'
}

export function isWorkspaceScopedUrl(url) {
  return typeof url === 'string' && OPS_API_PATTERN.test(url)
}

// Job center pages live in the workbench. Console and settings pages work on
// workspaces they name explicitly, whatever is selected in the workbench.
export function isWorkspaceRoute(path) {
  return typeof path === 'string' && path.startsWith('/workbench/')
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
 * Send the selected workspace with job center requests.
 *
 * - `config.workspace === false` sends no workspace (the personal workspace), e.g. to
 *   list the requester's own authorized accounts for an asset request.
 * - An explicit header wins over the selection.
 * - Without a selection the backend uses the personal workspace.
 * - With `routePath`, only requests made on workbench pages carry the selection.
 */
export function applyWorkspaceHeader(config, workspaceId, { routePath } = {}) {
  if (!config) return config
  config.headers = config.headers || {}
  if (config.workspace === false) {
    deleteHeader(config.headers, WORKSPACE_HEADER)
    return config
  }
  if (getHeader(config.headers, WORKSPACE_HEADER) || !workspaceId) return config
  if (!isWorkspaceScopedUrl(config.url)) return config
  if (routePath !== undefined && !isWorkspaceRoute(routePath)) return config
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

// Used until the workspace list loads. The backend gives users every action in their
// personal workspace.
export const PERSONAL_WORKSPACE_PLACEHOLDER = Object.freeze({
  id: '',
  name: '',
  type: { value: 'personal' },
  my_role: { value: 'owner' },
  my_actions: WORKSPACE_ACTIONS,
  can_quick_run: true,
  settings: {}
})

// The selected team workspace, else the personal one (the backend default without a header).
export function resolveCurrentWorkspace(workspaces, currentId) {
  const list = Array.isArray(workspaces) ? workspaces : []
  if (currentId) {
    const team = list.find((item) => item?.id === currentId && isTeamWorkspace(item))
    if (team) return team
  }
  return list.find((item) => !isTeamWorkspace(item)) || PERSONAL_WORKSPACE_PLACEHOLDER
}

/**
 * What the current user may do in a workspace, as computed by the backend:
 * `my_actions` covers workspace roles and the organization administrator override,
 * and `can_quick_run` whether ad hoc commands and file uploads are allowed.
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
    quickRun: Boolean(workspace?.can_quick_run)
  }
}

// Users or user groups of the workspace organization that managers can add as members.
export function memberCandidatesUrl(workspaceId, type = 'user') {
  const query = new URLSearchParams({ type })
  return `/api/v1/ops/my-workspaces/${workspaceId}/member-candidates/?${query}`
}

export function isUserInList(users, userId) {
  if (!userId || !Array.isArray(users)) return false
  return users.some((user) => (user?.id ?? user) === userId)
}

export const ASSET_REQUESTS_URL = '/api/v1/ops/workspace-asset-requests/'
export const APPROVE_PERM = 'ops.approve_workspaceassetrequest'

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
