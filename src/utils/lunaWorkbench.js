// Job console links use Lina's normal layout and workspace selection.
const tickets = /^\/tickets\/(my-tickets|assigned-tickets|tickets)(\/|$)/
const legacy = new Map([
  ['/workbench/home', 'home'],
  ['/workbench/assets', 'assetList'],
  ['/workbench/assets/personal-credentials', 'credentials'],
  ['/workbench/system-tools', 'tools']
])

export function isLunaSurface(path, search = window.location.search) {
  return (
    new URLSearchParams(search).get('surface') === 'luna' &&
    (tickets.test(path) || legacy.has(path))
  )
}

export function lunaDestination(to, prefix, search = window.location.search) {
  if (isLunaSurface(to.path, search)) return null
  const target = legacy.get(to.path.replace(/\/$/, '')) || (tickets.test(to.path) && to.fullPath)
  if (!target) return null
  const query = new URLSearchParams({ workbench: target })
  if (typeof to.query.oid === 'string') query.set('oid', to.query.oid)
  return prefix.replace(/\/$/, '') + '/luna/?' + query
}
