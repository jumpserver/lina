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
    'opsWorkspace/perms': perms,
    'opsWorkspace/approvalCount': 0
  }
}
const granted = new Set()
const jobConsole = new Function(
  'defineAsyncComponent',
  'markRaw',
  'Layout',
  'i18n',
  'empty',
  'store',
  'hasPermission',
  'getFirstAccessibleChildPath',
  ...Object.keys(opsWorkspace),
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
  (perm) => granted.has(perm),
  () => '',
  ...Object.values(opsWorkspace)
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
  assert.equal(router.currentRoute.value.meta.activeMenu, '/jobs/projects')
  assert.equal(router.resolve({ name: 'ScriptList' }).path, '/jobs/scripts')
  assert.equal(router.resolve({ name: 'ProjectList' }).path, '/jobs/projects')
  assert.equal(router.resolve({ name: 'JobManagement' }).path, '/jobs/job-templates')
})

test('former job center URLs open in the job console', async () => {
  for (const [from, to] of [
    ['/workbench/ops', '/jobs/overview'],
    ['/workbench/ops?tab=library', '/jobs/library'],
    ['/workbench/ops?tab=approvals&oid=o1', '/jobs/approvals?oid=o1'],
    ['/workbench/ops/library', '/jobs/library'],
    ['/workbench/ops/approvals', '/jobs/approvals'],
    [`/workbench/ops/w/${TEAM}`, `/jobs/overview?workspace=${TEAM}`],
    [
      `/workbench/ops/w/${TEAM}/executions/${EXECUTION}?oid=o1`,
      `/jobs/executions/${EXECUTION}?oid=o1&workspace=${TEAM}`
    ],
    ['/workbench/ops/w/personal/job/j1', '/jobs/job-templates/j1?workspace=personal'],
    ['/workbench/ops/job/j1', '/jobs/job-templates/j1?workspace=personal'],
    ['/workbench/ops/command/c1/update', '/jobs/scripts/c1/update?workspace=personal'],
    ['/workbench/ops/templates?tab=Playbook', '/jobs/projects?workspace=personal'],
    ['/workbench/ops/templates', '/jobs/scripts?workspace=personal'],
    ['/workbench/ops/adhoc', '/jobs/quick-job?workspace=personal'],
    ['/workbench/ops/workspace', '/jobs/settings?workspace=personal']
  ]) {
    const router = await setup(from)
    assert.equal(router.currentRoute.value.fullPath, to, from)
  }
})

test('team-only pages need a team workspace', async () => {
  perms.isTeam = false
  let router = await setup('/jobs/pool')
  assert.equal(router.currentRoute.value.path, '/jobs/overview')
  router = await setup('/jobs/members')
  assert.equal(router.currentRoute.value.path, '/jobs/overview')
  perms.isTeam = true
  // The pool and members are tabs of the workspace settings.
  router = await setup(`/jobs/pool?workspace=${TEAM}`)
  assert.equal(router.currentRoute.value.fullPath, `/jobs/settings?workspace=${TEAM}&tab=pool`)
  router = await setup('/jobs/members')
  assert.equal(router.currentRoute.value.fullPath, '/jobs/settings?tab=members')
  perms.isTeam = false
})

test('merged pages open as tabs', async () => {
  for (const [from, to] of [
    ['/jobs/file-transfer?oid=o1', '/jobs/quick-job?oid=o1&tab=file'],
    ['/jobs/variable-sets', '/jobs/variables?tab=variable-sets'],
    ['/jobs/credentials', '/jobs/variables?tab=credentials'],
    ['/jobs/team-workspaces', '/jobs/workspaces?tab=team'],
    ['/jobs/auto-approval-rules', '/jobs/approvals?tab=rules'],
    ['/jobs/asset-requests', '/jobs/approvals?tab=pending']
  ]) {
    const router = await setup(from)
    assert.equal(router.currentRoute.value.fullPath, to, from)
  }
  const router = await setup('/jobs/overview')
  // Forms return to the list by name, which opens its tab.
  await router.push({ name: 'CredentialList' })
  assert.equal(router.currentRoute.value.fullPath, '/jobs/variables?tab=credentials')
  await router.push({ name: 'TeamWorkspaceDetail', params: { id: 'w1' } })
  assert.equal(router.currentRoute.value.path, '/jobs/team-workspaces/w1')
  await router.push({ name: 'WorkspaceAutoApprovalRuleUpdate', params: { id: 'r1' } })
  assert.equal(router.currentRoute.value.meta.activeMenu, '/jobs/approvals')
  await router.push({ name: 'CredentialDetail', params: { id: 'c1' } })
  assert.equal(router.currentRoute.value.meta.activeMenu, '/jobs/variables')
})

test('the sidebar has one entry per merged page', () => {
  const visible = (routes) =>
    routes.filter((route) => route.hidden !== true).map((route) => route.path)
  assert.deepEqual(visible(jobConsole.children).slice(0, 4), [
    '/jobs/overview',
    '/jobs/quick-job',
    '/jobs/job-templates',
    '/jobs/executions'
  ])
  const group = (path) => visible(jobConsole.children.find((route) => route.path === path).children)
  assert.deepEqual(group('/jobs/resources'), [
    '/jobs/scripts',
    '/jobs/projects',
    '/jobs/inventories',
    '/jobs/variables'
  ])
  assert.deepEqual(group('/jobs/space'), ['/jobs/settings'])
  assert.deepEqual(group('/jobs/collaboration'), ['/jobs/library', '/jobs/approvals'])
})

test('the sidebar follows the current workspace', () => {
  const hidden = (name) => findRoute(jobConsole.children, name).hidden()
  perms.isTeam = false
  perms.quickRun = true
  assert.equal(hidden('QuickAdhoc'), false)
  perms.isTeam = true
  perms.quickRun = false
  assert.equal(hidden('QuickAdhoc'), true)
  // Approvals: approvers with the permission, or with requests to process.
  assert.equal(hidden('OpsAssetApprovals'), true)
  store.getters['opsWorkspace/approvalCount'] = 2
  assert.equal(hidden('OpsAssetApprovals'), false)
  store.getters['opsWorkspace/approvalCount'] = 0
  granted.add(opsWorkspace.APPROVE_PERM)
  assert.equal(hidden('OpsAssetApprovals'), false)
  granted.clear()
  // Administrators of the automatic approval rules, without approving requests themselves.
  granted.add('workspaces.view_workspaceassetautoapprovalrule')
  assert.equal(hidden('OpsAssetApprovals'), false)
  granted.clear()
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
    ['/jobs/templates?tab=Playbook&oid=o1', '/jobs/projects?oid=o1'],
    ['/jobs/command/c1/update', '/jobs/scripts/c1/update'],
    ['/jobs/playbook/p1#files', '/jobs/projects/p1#files']
  ]) {
    const router = await setup(from)
    assert.equal(router.currentRoute.value.fullPath, to, from)
  }
})
