// Platforms only carry a parent ID. Keep their original IDs for metrics and list filters.
export function categorySubtree(nodes, category) {
  const root = nodes.find(
    (node) => node.meta?.type === 'category' && node.meta.category === category
  )
  if (!root) return []

  const children = new Map()
  for (const node of nodes) {
    if (!children.has(node.pId)) children.set(node.pId, [])
    children.get(node.pId).push(node)
  }
  const branch = [{ ...root, pId: null, open: true }]
  for (const node of branch) {
    for (const child of children.get(node.id) || []) branch.push(child)
    children.delete(node.id)
  }
  return branch
}
