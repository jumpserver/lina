import { isEqual } from 'lodash-es'

/**
 * Refresh a detail page's object in place after its draft changed or was published.
 *
 * Values that did not change keep their identity: the variable tables watch their arrays
 * and save them when they change, so replacing an equal array would save it again.
 * `data` is the resource as an update returned it; without it the resource is fetched.
 */
export async function refreshRevisionedObject(vm, object, url, data = null) {
  if (data && 'has_unpublished_changes' in data) {
    object.has_unpublished_changes = data.has_unpublished_changes
    object.latest_revision = data.latest_revision
    if ('edit_hash' in data) {
      object.edit_hash = data.edit_hash
      object.code_source = data.code_source
      object.variable = data.variable
    }
    return
  }
  const fresh = await vm.$axios.get(url)
  for (const [key, value] of Object.entries(fresh || {})) {
    if (!isEqual(object[key], value)) object[key] = value
  }
}
