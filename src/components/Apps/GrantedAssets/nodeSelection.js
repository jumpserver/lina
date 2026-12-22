import { getAuthorizationAssetsUrl } from './treeDataSource'

export function nodeAssetIds(nodes) {
  const ids = new Set()
  for (const node of nodes) {
    for (const id of node.assetIds) ids.add(id)
  }
  return ids
}

export function summarizeSelection(manualIds, rows, inheritedIds) {
  if (!inheritedIds?.size) return { count: manualIds.length, rows }
  return {
    count: inheritedIds.size + manualIds.filter((id) => !inheritedIds.has(id)).length,
    rows: rows.filter((row) => !inheritedIds.has(row.id))
  }
}

export function isDescendant(key, parentKey) {
  return key.startsWith(parentKey + ':')
}

// Only fetch IDs for the selection preview. A user may reach the same asset
// through multiple nodes, so adding tree counts would overstate the scope.
export async function loadNodeAssetIds(request, baseUrl, node, signal) {
  const url = getAuthorizationAssetsUrl(baseUrl, node)
  const ids = new Set()
  let count
  do {
    const page = await request.get(url, {
      params: { fields: 'id', order: 'name,address', limit: 1000, offset: ids.size },
      signal,
      disableFlashErrorMsg: true
    })
    count ??= page.count
    if (page.count !== count || !Number.isInteger(count) || !Array.isArray(page.results)) {
      throw new Error('Invalid asset page')
    }
    for (const { id } of page.results) {
      if (!id || ids.has(id)) throw new Error('Asset page changed during selection')
      ids.add(id)
    }
    if (!page.next || !page.results.length) break
  } while (ids.size < count)
  if (ids.size !== count) throw new Error('Incomplete asset selection')
  return Object.freeze([...ids])
}
