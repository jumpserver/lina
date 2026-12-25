import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createMemoryHistory, createRouter } from 'vue-router'
import * as opsWorkspace from '../src/utils/jms/opsWorkspace.js'

const stub = { render: () => null }

// The job console routes, with stub pages (route components are never rendered here).
const source = await readFile(new URL('../src/router/jobs/index.js', import.meta.url), 'utf8')
const perms = { isTeam: false, quickRun: true }
const store = {
  getters: {
    publicSettings: { SECURITY_COMMAND_EXECUTION: true },
    workbenchOrgs: [{ id: 'o1' }],
    'opsWorkspace/perms': perms
  }
}
const jobConsole = new Function(
  'defineAsyncComponent',
  'markRaw',
  'Layout',
  'i18n',
  'empty',
  'store',
  'getFirstAccessibleChildPath',
  source
    .replace(/^import[\s\S]*?from ['"][^'"]+['"]\s*$/gm, '')
    .replace(/\(\) => import\([^)]*\)/g, '() => Promise.resolve({ render: () => null })')
    .replace('export default', 'return')
)(
  (loader) => loader,
  (value) => value,
  stub,
  { t: (key) => key },
  stub,
  store,
  () => ''
)

// The former job center of the workbench only redirects (see router/workbench).
const legacy = {
  path: '/workbench/ops/:rest(.*)*',
  redirect: opsWorkspace.legacyJobCenterLocation
}

const TEAM = '6f2b7c1e-0d4a-4e57-9a3b-2c1d0e9f8a7b'
const EXECUTION = '0b9a8c7d-6e5f-4a3b-8c2d-1e0f9a8b7c6d'

async function setup(start = '/jobs/overview') {
  const router = createRouter({ history: createMemoryHistory(), routes: [jobConsole, legacy] })
  await router.push(start)
  return router
}

function findRoute(routes, name) {
  for (const route of routes) {
    if (route.name === name) return route
    const found = route.children && findRoute(route.children, name)
    if (found) return found
  }
  return null
}

test('notification links name their workspace in the query', async () => {
  // The shape the backend builds: /jobs/executions/<id>?workspace=<id>&oid=<org>
  const router = await setup(`/jobs/executions/${EXECUTION}?workspace=${TEAM}&oid=org-2`)
  const route = router.currentRoute.value
  assert.equal(route.name, 'ExecutionDetail')
  assert.deepEqual(route.params, { id: EXECUTION })
  const linked = opsWorkspace.workspaceFromLocation(route)
  assert.equal(linked.ref, TEAM)
  // `oid` stays: requests use it and startup switches to that organization.
  assert.deepEqual(linked.location.query, { oid: 'org-2' })
  assert.equal(router.resolve(linked.location).fullPath, `/jobs/executions/${EXECUTION}?oid=org-2`)
})

test('pages have flat paths without the workspace', async () => {
  const router = await setup('/jobs/job-templates')
  for (const [name, path] of [
    ['JobDetail', '/jobs/job-templates/j1'],
    ['JobUpdate', '/jobs/job-templates/j1/update'],
    ['AdhocDetail', '/jobs/scripts/j1'],
    ['AdhocUpdate', '/jobs/scripts/j1/update'],
    ['PlaybookDetail', '/jobs/projects/j1'],
    ['PlaybookUpdate', '/jobs/projects/j1/update'],
    ['ExecutionDetail', '/jobs/executions/j1']
  ]) {
    assert.equal(router.resolve({ name, params: { id: 'j1' } }).path, path, name)
  }
  assert.equal(router.resolve({ name: 'OpsWorkspacePool' }).path, '/jobs/pool')
  assert.equal(router.resolve({ name: 'OpsLibrary' }).path, '/jobs/library')
  assert.equal(router.resolve({ name: 'OpsAssetApprovals' }).path, '/jobs/approvals')
  await router.push({ name: 'AdhocDetail', params: { id: 'c1' } })
  assert.equal(router.currentRoute.value.meta.activeMenu, '/jobs/scripts')
  await router.push({ name: 'PlaybookDetail', params: { id: 'p1' } })
  assert.equal(router.currentRoute.value.meta.activeMenu, '/jobs/scripts')
  assert.equal(router.resolve({ name: 'ScriptList' }).path, '/jobs/scripts')
  assert.equal(router.resolve({ name: 'ProjectList' }).path, '/jobs/projects')
  assert.equal(router.resolve({ name: 'JobManagement' }).path, '/jobs/job-templates')
})

test('former job center URLs open in the job console', async () => {
  for (const [from, to] of [
    ['/workbench/ops', '/jobs/overview'],
    ['/workbench/ops?tab=library', '/jobs/library'],
    ['/workbench/ops?tab=approvals&oid=o1', '/jobs/settings?oid=o1&tab=approvals'],
    ['/workbench/ops/library', '/jobs/library'],
    ['/workbench/ops/approvals', '/jobs/settings?tab=approvals'],
    [`/workbench/ops/w/${TEAM}`, `/jobs/overview?workspace=${TEAM}`],
    [
      `/workbench/ops/w/${TEAM}/executions/${EXECUTION}?oid=o1`,
      `/jobs/executions/${EXECUTION}?oid=o1&workspace=${TEAM}`
    ],
    ['/workbench/ops/w/personal/job/j1', '/jobs/job-templates/j1?workspace=personal'],
    ['/workbench/ops/job/j1', '/jobs/job-templates/j1?workspace=personal'],
    ['/workbench/ops/command/c1/update', '/jobs/scripts/c1/update?workspace=personal'],
    ['/workbench/ops/templates?tab=Playbook', '/jobs/scripts?workspace=personal&tab=projects'],
    ['/workbench/ops/templates', '/jobs/scripts?workspace=personal'],
    ['/workbench/ops/adhoc', '/jobs/quick-job?workspace=personal'],
    ['/workbench/ops/workspace', '/jobs/settings?workspace=personal']
  ]) {
    const router = await setup(from)
    assert.equal(router.currentRoute.value.fullPath, to, from)
  }
})

test('workspace links resolve before the guard loads the selected team', async () => {
  perms.isTeam = false
  for (const [from, to] of [
    ['/jobs/collaboration', '/jobs/library'],
    ['/jobs/space', '/jobs/settings'],
    ['/jobs/members', '/jobs/settings?tab=members'],
    [`/jobs/members?workspace=${TEAM}`, `/jobs/settings?workspace=${TEAM}&tab=members`],
    [`/jobs/pool?workspace=${TEAM}`, `/jobs/settings?workspace=${TEAM}&tab=pool`],
    ['/jobs/settings?tab=pending', '/jobs/settings?tab=approvals&approvalScope=current'],
    ['/jobs/approvals?oid=o1', '/jobs/settings?oid=o1&tab=approvals'],
    ['/jobs/approvals?tab=pending', '/jobs/settings?tab=approvals'],
    ['/jobs/approvals?tab=approved', '/jobs/settings?approvalStatus=approved&tab=approvals'],
    ['/jobs/approvals?tab=rejected#list', '/jobs/settings?approvalStatus=rejected&tab=approvals#list'],
    ['/jobs/approvals?tab=rules', '/jobs/settings?tab=rules']
  ]) {
    const router = await setup(from)
    assert.equal(router.currentRoute.value.fullPath, to, from)
  }
})

test('merged pages open as tabs', async () => {
  for (const [from, to] of [
    ['/jobs/projects?workspace=w1#top', '/jobs/scripts?workspace=w1&tab=projects#top'],
    ['/jobs/file-transfer?oid=o1', '/jobs/quick-job?oid=o1&tab=file'],
    ['/jobs/variables?workspace=w1', '/jobs/inventories?workspace=w1&tab=variable-sets'],
    ['/jobs/variables?tab=credentials#top', '/jobs/inventories?tab=credentials#top'],
    ['/jobs/variable-sets', '/jobs/inventories?tab=variable-sets'],
    ['/jobs/credentials', '/jobs/inventories?tab=credentials'],
    ['/jobs/team-workspaces', '/jobs/workspaces?tab=team'],
    ['/jobs/auto-approval-rules', '/jobs/settings?tab=rules'],
    ['/jobs/asset-requests', '/jobs/settings?tab=approvals']
  ]) {
    const router = await setup(from)
    assert.equal(router.currentRoute.value.fullPath, to, from)
  }
  const router = await setup('/jobs/overview')
  // Forms return to the list by name, which opens its tab.
  await router.push({ name: 'CredentialList' })
  assert.equal(router.currentRoute.value.fullPath, '/jobs/inventories?tab=credentials')
  await router.push({ name: 'TeamWorkspaceDetail', params: { id: 'w1' } })
  assert.equal(router.currentRoute.value.path, '/jobs/team-workspaces/w1')
  await router.push({ name: 'WorkspaceAutoApprovalRuleUpdate', params: { id: 'r1' } })
  assert.equal(router.currentRoute.value.meta.activeMenu, '/jobs/settings')
  await router.push({ name: 'CredentialDetail', params: { id: 'c1' } })
  assert.equal(router.currentRoute.value.meta.activeMenu, '/jobs/inventories')
})

test('the sidebar has one entry per merged page', () => {
  const visible = (routes) =>
    routes.filter((route) => route.hidden !== true).map((route) => route.path)
  assert.deepEqual(visible(jobConsole.children), [
    '/jobs/overview',
    '/jobs/library',
    '/jobs/quick-job',
    '/jobs/job-templates',
    '/jobs/executions',
    '/jobs/resources'
  ])
  const overview = findRoute(jobConsole.children, 'JobConsoleOverview')
  assert.equal(overview.meta.menuTitle || overview.meta.title, 'Overview')
  const group = (path) => visible(jobConsole.children.find((route) => route.path === path).children)
  assert.deepEqual(group('/jobs/resources'), ['/jobs/scripts', '/jobs/inventories'])
  assert.ok(!findRoute(jobConsole.children, 'OpsLibrary').meta.sidebarBottom)
  assert.equal(findRoute(jobConsole.children, 'OpsWorkspaceSettings').hidden, true)
  assert.equal(findRoute(jobConsole.children, 'OpsAssetApprovals').hidden, true)
})

test('workspace settings opens from the switcher without switching workspaces', async () => {
  const router = await setup('/jobs/scripts?tab=scripts&oid=org-2')
  const source = await readFile(
    new URL('../src/views/ops/Workspace/WorkspaceSwitcher.vue', import.meta.url), 'utf8'
  )
  const script = source.split('<script>')[1].split('</script>')[0]
    .replace(/^import .*$/gm, '')
    .replace('export default', 'return')
  const switcher = new Function('mapGetters', 'WorkspaceFormDialog', script)(() => ({}), {})
  const vm = { $router: router, $route: router.currentRoute.value, $t: (key) => key }
  const [settings] = switcher.computed.actions.call(vm)
  assert.equal(settings.label, 'OpsWorkspace.Settings')
  assert.equal(settings.disabled, false)
  const navigated = new Promise((resolve) => router.afterEach(resolve))
  switcher.methods.onChange.call(vm, settings.value)
  assert.equal((await navigated).fullPath, '/jobs/settings?oid=org-2')
})

test('the sidebar follows the current workspace', () => {
  const hidden = (name) => findRoute(jobConsole.children, name).hidden()
  perms.isTeam = false
  perms.quickRun = true
  assert.equal(hidden('QuickAdhoc'), false)
  perms.isTeam = true
  perms.quickRun = false
  assert.equal(hidden('QuickAdhoc'), true)
  perms.isTeam = false
  perms.quickRun = true
})

test('the job console is its own view with the workbench organizations', () => {
  assert.equal(jobConsole.path, '/jobs/')
  assert.equal(jobConsole.meta.view, 'jobs')
  assert.equal(jobConsole.meta.showNavSwitcher(), true)
  assert.equal(jobConsole.meta.hidden(), false)
  assert.ok(jobConsole.meta.sidebarHeader)
})

test('job console URLs from before the resource rename open the new pages', async () => {
  for (const [from, to] of [
    ['/jobs/job', '/jobs/job-templates'],
    ['/jobs/job/j1?oid=o1', '/jobs/job-templates/j1?oid=o1'],
    ['/jobs/job/create?type=playbook', '/jobs/job-templates/create?type=playbook'],
    ['/jobs/templates', '/jobs/scripts'],
    ['/jobs/templates?tab=Playbook&oid=o1', '/jobs/scripts?oid=o1&tab=projects'],
    ['/jobs/command/c1/update', '/jobs/scripts/c1/update'],
    ['/jobs/playbook/p1#files', '/jobs/projects/p1#files']
  ]) {
    const router = await setup(from)
    assert.equal(router.currentRoute.value.fullPath, to, from)
  }
})
