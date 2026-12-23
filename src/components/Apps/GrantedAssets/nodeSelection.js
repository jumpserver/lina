import { getAuthorizationAssetsUrl } from './treeDataSource'

export function isDescendant(key, parentKey) {
  return key.startsWith(parentKey + ':')
}

// Keep the same asset details as a manual pick, without loading full table rows.
export async function loadNodeAssets(request, baseUrl, node, signal) {
  const url = getAuthorizationAssetsUrl(baseUrl, node)
  const assets = new Map()
  let count
  do {
    const page = await request.get(url, {
      params: {
        fields: 'id,name,type,icon_url',
        order: 'name,address',
        limit: 1000,
        offset: assets.size
      },
      signal,
      disableFlashErrorMsg: true
    })
    count ??= page.count
    if (page.count !== count || !Number.isInteger(count) || !Array.isArray(page.results)) {
      throw new Error('Invalid asset page')
    }
    for (const row of page.results) {
      if (!row.id || assets.has(row.id)) throw new Error('Asset page changed during selection')
      assets.set(row.id, row)
    }
    if (!page.next || !page.results.length) break
  } while (assets.size < count)
  if (assets.size !== count) throw new Error('Incomplete asset selection')
  return Object.freeze([...assets.values()])
}
