// Template market helpers. Free of app imports for unit tests.
import {
  getWorkspacePerms,
  isTeamWorkspace,
  WORKSPACE_HEADER,
  WORKSPACE_QUERY,
  workspaceRef
} from '../../../utils/jms/opsWorkspace.js'

export const LIBRARY_URL = '/api/v1/ops/library-items/'
// Published resources: a revision of a script, a playbook project or a job template.
export const RESOURCE_TYPES = ['script', 'project', 'job_template']
// Names of items published before job templates could be (the API still accepts them).
const LEGACY_TYPES = { adhoc: 'script', playbook: 'project' }
// The revision kinds of src/utils/jms/resourceRevisions.js.
const REVISION_KINDS = { script: 'script', project: 'project', job_template: 'jobTemplate' }
const DETAIL_ROUTES = {
  script: 'AdhocDetail',
  project: 'PlaybookDetail',
  job_template: 'JobDetail'
}

export function libraryItemUrl(id, action = '') {
  return `${LIBRARY_URL}${id}/${action ? `${action}/` : ''}`
}

// A file of a project item, or of the project a job template item bundles.
export function libraryFileUrl(id, path) {
  return `${libraryItemUrl(id, 'file')}?${new URLSearchParams({ path })}`
}

export function resourceTypeOf(item) {
  const value = item?.resource_type?.value ?? item?.resource_type ?? ''
  return LEGACY_TYPES[value] || value
}

export function revisionKind(resourceType) {
  return REVISION_KINDS[LEGACY_TYPES[resourceType] || resourceType] || ''
}

// Copying needs the edit role in the workspace and the permission to add each resource it
// creates: job templates bring their script or project along.
export function copyPermissions(item) {
  const type = resourceTypeOf(item)
  if (type === 'project') return ['ops.add_project']
  if (type !== 'job_template') return ['ops.add_script']
  const content = item?.content || {}
  return [
    'ops.add_jobtemplate',
    ...(content.script ? ['ops.add_script'] : []),
    ...(content.project ? ['ops.add_project'] : [])
  ]
}

// Parameters the item defines itself (a job template's own, not those of its script or project).
export function itemParameters(item) {
  const content = item?.content || {}
  const list = content.parameters ?? content.variables
  return Array.isArray(list) ? list : []
}

export function itemFiles(item) {
  const content = item?.content || {}
  const files = content.files ?? content.project?.files
  return Array.isArray(files) ? files : []
}

// What a job template used that its copy has to set up again; null for other items.
export function itemRequires(item) {
  if (resourceTypeOf(item) !== 'job_template') return null
  const requires = item?.content?.requires || {}
  const list = (value) => (Array.isArray(value) ? value : [])
  const result = {
    groups: list(requires.groups),
    targetGroup: requires.target_group || '',
    inventory: requires.inventory || '',
    variableSets: list(requires.variable_sets),
    credentials: list(requires.credentials)
  }
  result.empty =
    !result.groups.length &&
    !result.targetGroup &&
    !result.inventory &&
    !result.variableSets.length &&
    !result.credentials.length
  return result
}

// Workspaces a template can be copied into: those where the user has the edit role.
export function copyTargets(workspaces) {
  const list = Array.isArray(workspaces) ? workspaces : []
  return list.filter((workspace) => getWorkspacePerms(workspace).edit)
}

// The current workspace when it accepts copies, else the personal one.
export function defaultCopyTarget(targets, preferredRef) {
  const list = Array.isArray(targets) ? targets : []
  return (
    list.find((workspace) => preferredRef && workspaceRef(workspace) === preferredRef) ||
    list.find((workspace) => preferredRef && workspace.id === preferredRef) ||
    list.find((workspace) => !isTeamWorkspace(workspace)) ||
    list[0] ||
    null
  )
}

// `{id}/copy/` copies into the workspace named by the header, wherever it is called from.
export function libraryCopyRequest(item, { workspace, name }) {
  return {
    url: libraryItemUrl(item.id, 'copy'),
    data: { name: String(name ?? '').trim() },
    config: workspace?.id ? { headers: { [WORKSPACE_HEADER]: workspace.id } } : { workspace: false }
  }
}

// The resource created by `{id}/copy/` ({ id, resource_type, name, dependencies }), opened in
// the target workspace (`?workspace=` switches to it).
export function copiedTemplateRoute(result, workspace) {
  if (!result?.id) return null
  const name = DETAIL_ROUTES[resourceTypeOf(result)] || DETAIL_ROUTES.script
  return { name, params: { id: result.id }, query: { [WORKSPACE_QUERY]: workspaceRef(workspace) } }
}

// `revision` is a published version number; empty publishes the latest one.
export function buildPublishPayload(resourceType, resource, value = {}) {
  if (!RESOURCE_TYPES.includes(resourceType)) {
    throw new Error(`Unknown template type: ${resourceType}`)
  }
  const payload = {
    resource_type: resourceType,
    resource_id: resource.id,
    name: (value.name ?? resource.name ?? '').trim(),
    comment: value.comment ?? resource.comment ?? ''
  }
  const revision = Number(value.revision)
  if (Number.isInteger(revision) && revision > 0) payload.revision = revision
  return payload
}
