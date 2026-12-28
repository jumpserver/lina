import { INVENTORIES_URL } from '../../../utils/jms/targets.js'

export function loadQuickTargets(axios, inventoryId, module, upload) {
  return axios.get(INVENTORIES_URL + inventoryId + '/quick-targets/', {
    params: { module: upload ? 'shell' : module, action: upload ? 'upload' : 'execute' }
  })
}

export function inventoryTargets(inventoryId, classified) {
  const runnable = classified?.required_error ? [] : classified?.runnable || []
  return {
    inventoryId,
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
  if (!request.inventoryId) {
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
    ...(targets.inventoryId && { inventoryId: targets.inventoryId, accounts: targets.accounts }),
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
export async function checkTargets(axios, request, inheritedIds) {
  const expected = new Set(request.assets)
  if (request.nodes.length) for (const id of inheritedIds) expected.add(id)
  const classified = request.inventoryId
    ? await loadQuickTargets(
        axios,
        request.inventoryId,
        request.module,
        request.type === 'upload_file'
      )
    : await axios.post('/api/v1/ops/classified-hosts/', request)
  // An explicit retry must stay within the subset the user just selected.
  if (request.inventoryId && request.retry) {
    // A new dependency cannot be dropped or silently added to an approved retry.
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
    else if (request.inventoryId && request.accounts.get(id) !== account) changed++
    else assets.push(id)
  }
  for (const { id } of classified.error) {
    if (!expected.delete(id) && !request.inventoryId) added++
  }
  const removed = expected.size
  const changes =
    added || removed || changed ? { added, removed, ...(changed && { changed }) } : null
  return { classified, assets, changes }
}
