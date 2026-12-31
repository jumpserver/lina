import { INVENTORIES_URL } from '../../../utils/jms/targets.js'
import { rowRequest, workspaceHeaderForRoute } from '../../../utils/jms/opsWorkspace.js'
import { getRequestOrgId } from '../../../utils/requestOrg.js'

// A quick run can outlive the page that submitted it, including the upload after job creation.
export function quickRunConfig(route, getters) {
  const config = rowRequest(workspaceHeaderForRoute(route, getters['opsWorkspace/currentRef']))
  const orgId = getRequestOrgId(route, getters.currentOrg?.id)
  if (orgId) config.headers = { ...config.headers, 'X-JMS-ORG': orgId }
  return config
}

export function loadQuickTargets(axios, inventoryId, module, upload, config) {
  return axios.get(INVENTORIES_URL + inventoryId + '/quick-targets/', {
    ...config,
    params: { module: upload ? 'shell' : module, action: upload ? 'upload' : 'execute' }
  })
}

export function inventoryTargets(inventoryId, classified, selectedIds = null) {
  const available = classified?.required_error ? [] : classified?.runnable || []
  const runnable = selectedIds
    ? available.filter(({ id, required }) => required || selectedIds.has(id))
    : available
  return {
    inventoryId,
    ...(selectedIds && available.length && { inventorySubset: true }),
    accounts: new Map(runnable.map(({ id, account }) => [id, account])),
    assets: runnable.map(({ id }) => id),
    nodes: [],
    inheritedIds: new Set()
  }
}

// Freeze only the reviewed hosts. Never bind a live selector or the inventory's variables.
export function confirmedTargets(request, ids, classified) {
  const payload = {
    assets: ids,
    nodes: [],
    module: request.module,
    ...(request.type && { type: request.type })
  }
  if (!request.accounts) {
    return { ...payload, runas: request.runas, runas_policy: request.runas_policy }
  }
  const selected = new Set(ids)
  const byAccount = new Map()
  for (const { id, account, required } of classified.runnable) {
    if (!selected.has(id) || !account) continue
    const key = JSON.stringify([account, !!required])
    if (!byAccount.has(key)) {
      byAccount.set(key, { kind: 'assets', ids: [], account, ...(required && { required: true }) })
    }
    byAccount.get(key).ids.push(id)
  }
  return {
    ...payload,
    runas_policy: 'skip',
    account_mode: 'custom',
    account_overrides: [...byAccount.values()]
  }
}

// Only the operation changes. The asset/node selection belongs to the workspace.
export function quickRequest(targets, runas, policy, module, upload) {
  return {
    assets: targets.assets,
    nodes: targets.nodes,
    ...(targets.inventoryId && { inventoryId: targets.inventoryId }),
    ...(targets.inventorySubset && { inventorySubset: true }),
    ...(targets.accounts && { accounts: targets.accounts }),
    ...(targets.assetNames && { assetNames: targets.assetNames }),
    runas,
    runas_policy: policy,
    module: upload ? 'shell' : module,
    ...(upload ? { type: 'upload_file' } : {})
  }
}

export function accountHints(axios, targets, query, upload) {
  return axios.post('/api/v1/ops/username-hints/', {
    assets: targets.assets,
    nodes: targets.nodes,
    query,
    ...(upload ? { action: 'upload' } : {})
  })
}

// A node can change between selection and submission. Newly discovered hosts
// require explicit confirmation, even if the total count stayed the same.
export async function checkTargets(axios, request, inheritedIds, config) {
  const expected = new Set(request.assets)
  if (request.nodes.length) for (const id of inheritedIds) expected.add(id)
  const classified = request.inventoryId
    ? await loadQuickTargets(
        axios,
        request.inventoryId,
        request.module,
        request.type === 'upload_file',
        config
      )
    : request.accounts
      ? await axios.post(
          '/api/v1/ops/quick-targets/',
          {
            targets: request.assets.map((id) => ({ id, account: request.accounts.get(id) })),
            action: request.type === 'upload_file' ? 'upload' : 'execute',
            module: request.module
          },
          config
        )
      : await axios.post('/api/v1/ops/classified-hosts/', request, config)
  // Keep both the confirmation dialog and execution within the explicitly chosen subset.
  if (request.inventoryId && (request.inventorySubset || request.retry)) {
    // A new dependency cannot be dropped or silently added to a reviewed selection.
    if (classified.runnable.some((host) => host.required && !expected.has(host.id))) {
      return { classified, assets: [], requiresReselection: true }
    }
    for (const key of ['runnable', 'error']) {
      classified[key] = classified[key].filter(({ id }) => expected.has(id))
    }
  }
  const assets = []
  let added = 0
  let changed = 0
  for (const { id, account } of classified.runnable) {
    if (!expected.delete(id)) added++
    else if (request.accounts && request.accounts.get(id) !== account) changed++
    else assets.push(id)
  }
  for (const host of classified.error) {
    const { id } = host
    // Core omits the name if a grant expired since selection.
    if (host.name === id && request.assetNames?.has(id)) host.name = request.assetNames.get(id)
    if (!expected.delete(id) && !request.inventoryId) added++
  }
  const removed = expected.size
  const changes =
    added || removed || changed ? { added, removed, ...(changed && { changed }) } : null
  return { classified, assets, changes }
}
