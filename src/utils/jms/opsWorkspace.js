// Job center workspaces: request header, persisted selection and role capabilities.
// Kept free of app imports so it can be unit tested with the Node test runner.

export const WORKSPACE_HEADER = 'X-JMS-WORKSPACE'
export const WORKSPACE_ROLES = ['owner', 'maintainer', 'operator', 'viewer']
export const WORKSPACE_ROLE_ACTIONS = {
  viewer: ['view'],
  operator: ['view', 'run'],
  maintainer: ['view', 'run', 'edit', 'stop'],
  owner: ['view', 'run', 'edit', 'stop', 'manage']
}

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

export const PERSONAL_WORKSPACE_PLACEHOLDER = Object.freeze({
  id: '',
  name: '',
  type: { value: 'personal' },
  my_role: { value: 'owner' },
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
 * What the current user may do in a workspace. Mirrors the backend role table:
 * quick runs (ad hoc commands, file uploads) need the edit role unless the
 * workspace lets operators quick run. The personal workspace belongs to its user.
 */
export function getWorkspacePerms(workspace) {
  const isTeam = isTeamWorkspace(workspace)
  const role = isTeam ? workspace?.my_role?.value || '' : 'owner'
  const actions = new Set(WORKSPACE_ROLE_ACTIONS[role] || [])
  const allowOperatorQuickRun = Boolean(workspace?.settings?.allow_operator_quick_run)
  return {
    role,
    isTeam,
    isPersonal: !isTeam,
    view: actions.has('view'),
    run: actions.has('run'),
    edit: actions.has('edit'),
    stop: actions.has('stop'),
    manage: actions.has('manage'),
    quickRun: actions.has('edit') || (allowOperatorQuickRun && actions.has('run'))
  }
}
