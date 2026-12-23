// Template market helpers. Free of app imports for unit tests.
import {
  getWorkspacePerms,
  isTeamWorkspace,
  WORKSPACE_HEADER,
  WORKSPACE_QUERY,
  workspaceRef
} from '../../../utils/jms/opsWorkspace.js'

export const LIBRARY_URL = '/api/v1/ops/library-items/'
export const RESOURCE_TYPES = ['adhoc', 'playbook']

export function libraryItemUrl(id, action = '') {
  return `${LIBRARY_URL}${id}/${action ? `${action}/` : ''}`
}

export function resourceTypeOf(item) {
  return item?.resource_type?.value ?? item?.resource_type ?? ''
}

// Copying needs the edit role in the workspace and the permission to add that kind of template.
export function copyPermission(item) {
  return resourceTypeOf(item) === 'playbook' ? 'ops.add_project' : 'ops.add_script'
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

// The template created by `{id}/copy/` ({ id, resource_type, name }), opened in the target
// workspace (`?workspace=` switches to it).
export function copiedTemplateRoute(result, workspace) {
  if (!result?.id) return null
  const name = result.resource_type === 'playbook' ? 'PlaybookDetail' : 'AdhocDetail'
  return { name, params: { id: result.id }, query: { [WORKSPACE_QUERY]: workspaceRef(workspace) } }
}

export function buildPublishPayload(resourceType, resource, value = {}) {
  if (!RESOURCE_TYPES.includes(resourceType)) {
    throw new Error(`Unknown template type: ${resourceType}`)
  }
  return {
    resource_type: resourceType,
    resource_id: resource.id,
    name: (value.name ?? resource.name ?? '').trim(),
    comment: value.comment ?? resource.comment ?? ''
  }
}
