// Template market helpers. Free of app imports for unit tests.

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
  return resourceTypeOf(item) === 'playbook' ? 'ops.add_playbook' : 'ops.add_adhoc'
}

// The template created by `{id}/copy/` ({ id, resource_type, name }).
export function copiedTemplateRoute(result) {
  if (!result?.id) return null
  const name = result.resource_type === 'playbook' ? 'PlaybookDetail' : 'AdhocDetail'
  return { name, params: { id: result.id } }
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
