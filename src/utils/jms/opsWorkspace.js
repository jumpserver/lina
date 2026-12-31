// Job console workspaces: current workspace, request header and capabilities.
// Kept free of app imports so it can be unit tested with the Node test runner.

export const WORKSPACE_HEADER = 'X-JMS-WORKSPACE'
export const WORKSPACE_ACTIONS = ['view', 'run', 'edit', 'stop', 'manage']

// Workspace pages have stable slug URLs. API headers and legacy links still use UUIDs.
export const JOB_CONSOLE_PATH = '/jobs'
export const JOB_CONSOLE_HOME = `${JOB_CONSOLE_PATH}/job-templates`
export const WORKSPACE_QUERY = 'workspace'
export const PERSONAL_WORKSPACE_REF = 'personal'

// Pages that only exist in team workspaces.
export const TEAM_ONLY_PATHS = [`${JOB_CONSOLE_PATH}/pool`, `${JOB_CONSOLE_PATH}/members`]

// Job center APIs, and the workspaces APIs that resolve the request workspace from the header
// (e.g. pool-assets/ and my-workspaces/current/).
const WORKSPACE_SCOPED_API_PATTERN = /\/api\/v1\/(ops|workspaces)\//
const UUID_PATTERN = /^[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}$/

export function isTeamWorkspace(workspace) {
  const type = workspace?.type?.value ?? workspace?.type
  return type === 'team'
}

export function isWorkspaceScopedUrl(url) {
  return typeof url === 'string' && WORKSPACE_SCOPED_API_PATTERN.test(url)
}

// How a workspace is named in links and in the stored selection.
export function workspaceRef(workspace) {
  return isTeamWorkspace(workspace) ? workspace.id : PERSONAL_WORKSPACE_REF
}

export function isJobConsolePath(path) {
  return (
    typeof path === 'string' &&
    (path === JOB_CONSOLE_PATH || path.startsWith(`${JOB_CONSOLE_PATH}/`))
  )
}

/**
 * A workspace ref from a link or from storage: `personal` (also for an empty value) or a
 * workspace id. Null for anything else, which is ignored.
 */
export function normalizeWorkspaceRef(value) {
  const ref = Array.isArray(value) ? value[0] : value
  if (ref === undefined || ref === null || ref === '' || ref === PERSONAL_WORKSPACE_REF) {
    return PERSONAL_WORKSPACE_REF
  }
  return typeof ref === 'string' && UUID_PATTERN.test(ref) ? ref : null
}

// Keep the original named routes for callers and old links, with scoped aliases for sharing.
const workspaceSections = { 'job-templates': 'jobs', scripts: 'resources' }

export function workspacePath(path, slug) {
  return path.replace(
    /^\/jobs\/([^/]+)/,
    (_, section) => `/jobs/w/${slug}/${workspaceSections[section] || section}`
  )
}

// The two resource lists share a page but have different route permissions.
export function workspaceResourceRoute(router) {
  return ['ScriptList', 'InventoryList'].find((name) => router.hasRoute(name))
}

// Workspace capabilities are checked separately for the current space or the global chooser.
export function canOpenQuickRun(vm) {
  return (
    !vm.$store.getters.currentOrgIsRoot &&
    vm.$router.hasRoute('QuickAdhoc') &&
    (vm.$hasPerm('rbac.view_filemanager') ||
      vm.$hasPerm(['ops.view_jobtemplate', 'ops.add_jobtemplate', 'ops.add_jobexecution']))
  )
}

// Keep the current workspace and organization, leaving page filters and drawer state behind.
export function workspacePageLocation(vm, name) {
  const { params, query } = vm.$route
  const { path } = vm.$router.resolve({ name })
  return {
    path: params.workspaceSlug ? workspacePath(path, params.workspaceSlug) : path,
    query: { oid: query.oid, workspace_org: query.workspace_org }
  }
}

export function workspaceBasePath(path) {
  return path.replace(/^\/jobs\/w\/[^/]+\/([^/]+)/, (_, section) => {
    const base = Object.keys(workspaceSections).find((key) => workspaceSections[key] === section)
    return '/jobs/' + (base || section)
  })
}

export function workspaceSlug(space) {
  return isTeamWorkspace(space) ? space.slug : PERSONAL_WORKSPACE_REF
}

// Where the selection of a user in an organization is stored.
export function workspaceStorageKey(userId, orgId) {
  return `opsWorkspace:${userId || ''}:${orgId || ''}`
}

/**
 * The `X-JMS-WORKSPACE` value for requests made on a route: the current workspace on job
 * console pages ('' for the personal workspace: no header means the personal workspace)
 * and null elsewhere, so other views never run in a team workspace.
 */
export function workspaceHeaderForRoute(route, currentRef) {
  if (!isJobConsolePath(route?.path)) return null
  if (route.meta?.joined) return ''
  const ref = normalizeWorkspaceRef(route.meta?.workspaceRef || currentRef)
  return !ref || ref === PERSONAL_WORKSPACE_REF ? '' : ref
}

/**
 * A job console link that names its workspace (`?workspace=`): the workspace and the same
 * location without the query, which is dropped once the workspace is selected. Null for
 * other links; an invalid value is dropped and selects nothing.
 */
export function workspaceFromLocation(to) {
  if (!isJobConsolePath(to?.path)) return null
  const query = to?.query || {}
  if (!Object.prototype.hasOwnProperty.call(query, WORKSPACE_QUERY)) return null
  const { [WORKSPACE_QUERY]: value, ...rest } = query
  return {
    ref: normalizeWorkspaceRef(value),
    location: { path: to.path, query: rest, hash: to.hash || '', replace: true }
  }
}

/**
 * The page to reload after switching workspaces, like switching organizations: records of
 * the previous workspace are left (ids are cut from the path, the query is dropped), and
 * team-only pages fall back to the job list in the personal workspace.
 */
export function workspaceSwitchPath(path, ref) {
  let target = String(path || '')
    .split('?')[0]
    .split('#')[0]
  if (!isJobConsolePath(target)) return JOB_CONSOLE_HOME
  target = workspaceBasePath(target)
  const segments = target.split('/')
  const index = segments.findIndex((segment) => UUID_PATTERN.test(segment) || /^\d+$/.test(segment))
  if (index !== -1) target = segments.slice(0, index).join('/')
  target = target.replace(/\/+$/, '')
  // Creating or editing a record of the previous workspace makes no sense either.
  target = target.replace(/\/(create|update)$/, '')
  if (target === JOB_CONSOLE_PATH) return JOB_CONSOLE_HOME
  const personal = normalizeWorkspaceRef(ref) === PERSONAL_WORKSPACE_REF
  if (personal && TEAM_ONLY_PATHS.includes(target)) return JOB_CONSOLE_HOME
  return target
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
 * The current workspace: from the user's joined workspaces, else the one fetched by
 * id (organization administrators may open team workspaces they did not join).
 */
export function resolveCurrentWorkspace(workspaces, ref, fetched) {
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
// The asset approvals page also holds the organization administration of requests and of
// automatic approval rules (moved from the console).
export const APPROVAL_PAGE_PERMS = [
  APPROVE_PERM,
  'workspaces.view_workspaceassetrequest',
  'workspaces.view_workspaceassetautoapprovalrule'
]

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

// A pending request may belong to a team the approver has not joined.
export function shouldShowApprovals({ hasPerm, count, isApprover = false }) {
  return Boolean(hasPerm || isApprover) || Number(count) > 0
}

// Former job center pages under `/workbench/ops/`, in the job console. Pages of a workspace
// (`w/<id|personal>/<tail>`) select it; pages from before workspaces (all their jobs and
// templates went to personal workspaces) select the personal workspace.
const LEGACY_RENAMED_TAILS = {
  adhoc: 'quick-job',
  workspace: 'settings',
  job: 'job-templates',
  command: 'scripts',
  playbook: 'projects'
}
const LEGACY_SHARED_PAGES = ['library', 'approvals']
const LEGACY_JOB_CENTER_PATH = '/workbench/ops'

export function legacyJobCenterLocation(to) {
  const path = String(to?.path || '')
  const base = `${LEGACY_JOB_CENTER_PATH}/`
  const tail = path.startsWith(base) ? path.slice(base.length).replace(/\/+$/, '') : ''
  const { tab, ...query } = { ...to?.query }
  const hash = to?.hash || ''
  let segments = tail ? tail.split('/') : []
  let ref = PERSONAL_WORKSPACE_REF
  const named = segments[0] === 'w'
  if (named) {
    ref = normalizeWorkspaceRef(segments[1]) || PERSONAL_WORKSPACE_REF
    segments = segments.slice(2)
  }
  const [head, ...rest] = segments
  if (!head && named) {
    return { path: JOB_CONSOLE_HOME, query: { ...query, [WORKSPACE_QUERY]: ref }, hash }
  }
  // The former home and its `?tab=` (the market, the approvals).
  if (!head) {
    if (LEGACY_SHARED_PAGES.includes(tab)) {
      return { path: `${JOB_CONSOLE_PATH}/${tab}`, query, hash }
    }
    return { path: '/jobs/overview', query, hash }
  }
  if (LEGACY_SHARED_PAGES.includes(head)) {
    return { path: `${JOB_CONSOLE_PATH}/${head}`, query, hash }
  }
  if (tab !== undefined) query.tab = tab
  const mapped = [LEGACY_RENAMED_TAILS[head] || head, ...rest].join('/')
  return {
    path: `${JOB_CONSOLE_PATH}/${mapped}`,
    query: { ...query, [WORKSPACE_QUERY]: ref },
    hash
  }
}

// Team workspace administration was in the console (/console/ops/...) before it moved to
// the job console: list pages became tabs, the rest kept their sub-paths.
const LEGACY_CONSOLE_OPS_PATH = '/console/ops'
const LEGACY_CONSOLE_OPS_PAGES = {
  workspaces: { base: '/jobs/team-workspaces', list: '/jobs/workspaces', tab: 'team' },
  'workspace-asset-requests': { list: '/jobs/approvals', tab: 'pending' },
  'workspace-asset-auto-approval-rules': {
    base: '/jobs/auto-approval-rules',
    list: '/jobs/approvals',
    tab: 'rules'
  }
}

export function legacyConsoleOpsLocation(to) {
  const path = String(to?.path || '')
  const base = `${LEGACY_CONSOLE_OPS_PATH}/`
  const tail = path.startsWith(base) ? path.slice(base.length).replace(/\/+$/, '') : ''
  const [head, ...rest] = tail ? tail.split('/') : []
  const { tab: _tab, ...query } = { ...to?.query }
  const hash = to?.hash || ''
  const page = LEGACY_CONSOLE_OPS_PAGES[head] || LEGACY_CONSOLE_OPS_PAGES.workspaces
  if (rest.length && page.base) return { path: `${page.base}/${rest.join('/')}`, query, hash }
  return { path: page.list, query: { ...query, tab: page.tab }, hash }
}

// An aggregate list has no active workspace. Pin requests to the selected row,
// including the explicit personal fallback for records predating workspaces.
export function rowRequest(workspaceId) {
  if (workspaceId === undefined) return {}
  return workspaceId
    ? { headers: { [WORKSPACE_HEADER]: workspaceId }, skipWorkspaceCheck: true }
    : { workspace: false }
}

export function rowWorkspace(vm, row) {
  const spaces = vm.$store.getters['opsWorkspace/workspaces']
  if (!row.workspace_id) return resolveWorkspaceRef(spaces, PERSONAL_WORKSPACE_REF)
  return spaces.find((space) => space.id === row.workspace_id)
}

export function rowLocation(vm, row, name) {
  const space = rowWorkspace(vm, row)
  const workspace = space ? workspaceRef(space) : row.workspace_id
  return { name, params: { id: row.id }, query: { workspace } }
}

export function workspaceColumn(vm) {
  return {
    label: vm.$t('Workspace'),
    minWidth: '130px',
    showOverflowTooltip: true,
    formatter(row) {
      const space = rowWorkspace(vm, row)
      if (!space) return vm.$t('OpsWorkspace.Unavailable')
      if (!isTeamWorkspace(space)) return vm.$t('OpsWorkspace.Personal')
      return vm.$store.getters.currentOrgIsRoot && space.org_name
        ? space.name + ' (' + space.org_name + ')'
        : space.name
    }
  }
}
