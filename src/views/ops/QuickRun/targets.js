// Only the operation changes. The asset/node selection belongs to the workspace.
export function quickRequest(targets, runas, policy, module, upload) {
  return {
    assets: targets.assets,
    nodes: targets.nodes,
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
  const classified = await axios.post('/api/v1/ops/classified-hosts/', request)
  const assets = []
  let added = 0
  for (const { id } of classified.runnable) {
    if (expected.delete(id)) assets.push(id)
    else added++
  }
  for (const { id } of classified.error) {
    if (!expected.delete(id)) added++
  }
  const removed = expected.size
  return { classified, assets, changes: added || removed ? { added, removed } : null }
}
