// Keep administrative workspaces, approval rules and ticket workflows in Lina.
// The user-facing editor routes also serve as standalone pages for the Luna client.
const tasks =
  /^\/(jobs\/(overview|quick-job|job-templates|executions|resources|scripts|projects|inventories|variable-sets|credentials|library)|tickets\/(my-tickets|assigned-tickets|tickets))(\/|$)/
const legacy = new Map([
  ['/workbench/home', 'home'],
  ['/workbench/assets', 'assetList'],
  ['/workbench/assets/personal-credentials', 'credentials'],
  ['/workbench/assets/file-transfer', '/jobs/quick-job?tab=file&workspace=personal'],
  ['/workbench/system-tools', 'tools']
])

export function isLunaSurface(path, search = window.location.search) {
  return (
    new URLSearchParams(search).get('surface') === 'luna' && (tasks.test(path) || legacy.has(path))
  )
}

export function lunaDestination(to, prefix, search = window.location.search) {
  if (isLunaSurface(to.path, search)) return null
  const target = legacy.get(to.path.replace(/\/$/, '')) || (tasks.test(to.path) && to.fullPath)
  if (!target) return null
  const query = new URLSearchParams({ workbench: target })
  if (typeof to.query.oid === 'string') query.set('oid', to.query.oid)
  return prefix.replace(/\/$/, '') + '/luna/?' + query
}
