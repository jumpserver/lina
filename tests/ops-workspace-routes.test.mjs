import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createMemoryHistory, createRouter } from 'vue-router'
import * as opsWorkspace from '../src/utils/jms/opsWorkspace.js'

// The job center routes, with stub pages (route components are never rendered here).
const source = await readFile(new URL('../src/router/workbench/ops.js', import.meta.url), 'utf8')
const jobCenter = new Function(
  'i18n',
  'empty',
  'store',
  ...Object.keys(opsWorkspace),
  source
    .replace(/^import[\s\S]*?from ['"][^'"]+['"]\s*$/gm, '')
    .replace(/\(\) => import\([^)]*\)/g, '() => Promise.resolve({ render: () => null })')
    .replace('export default', 'return')
)(
  { t: (key) => key },
  { render: () => null },
  { getters: { publicSettings: { SECURITY_COMMAND_EXECUTION: true } } },
  ...Object.values(opsWorkspace)
)

const TEAM = '6f2b7c1e-0d4a-4e57-9a3b-2c1d0e9f8a7b'
const EXECUTION = '0b9a8c7d-6e5f-4a3b-8c2d-1e0f9a8b7c6d'

async function setup(start = '/workbench/ops') {
  const router = createRouter({ history: createMemoryHistory(), routes: [jobCenter] })
  await router.push(start)
  return router
}

test('notification links open the execution inside its workspace', async () => {
  // The shape the backend webhook builds: /workbench/ops/w/<workspace>/executions/<id>?oid=<org>
  const router = await setup(`/workbench/ops/w/${TEAM}/executions/${EXECUTION}?oid=org-2`)
  const route = router.currentRoute.value
  assert.equal(route.name, 'ExecutionDetail')
  assert.deepEqual(route.params, { workspaceId: TEAM, id: EXECUTION })
  // `oid` stays in the URL: requests use it and startup switches to that organization.
  assert.equal(route.query.oid, 'org-2')
  assert.equal(opsWorkspace.workspaceHeaderForRoute(route), TEAM)

  const personal = router.resolve(`/workbench/ops/w/personal/executions/${EXECUTION}`)
  assert.equal(personal.name, 'ExecutionDetail')
  assert.equal(opsWorkspace.workspaceHeaderForRoute(personal), '')
})

test('named links inside a workspace stay in it', async () => {
  const router = await setup(`/workbench/ops/w/${TEAM}/job`)
  await router.push({ name: 'JobDetail', params: { id: 'j1' } })
  assert.equal(router.currentRoute.value.path, `/workbench/ops/w/${TEAM}/job/j1`)
  await router.push({ name: 'AdhocDetail', params: { id: 'c1' } })
  assert.equal(router.currentRoute.value.path, `/workbench/ops/w/${TEAM}/command/c1`)
  const meta = router.currentRoute.value.meta
  assert.equal(meta.opsTab, 'templates')
  assert.equal(meta.opsTabRoot, false)
  assert.equal(meta.activeMenu, '/workbench/ops')
  // Outside a workspace the workspace must be named.
  const home = await setup('/workbench/ops')
  assert.throws(() => home.resolve({ name: 'JobDetail', params: { id: 'j1' } }))
  assert.equal(
    home.resolve({ name: 'JobDetail', params: { workspaceId: 'personal', id: 'j1' } }).path,
    '/workbench/ops/w/personal/job/j1'
  )
})

test('former job center URLs redirect', async () => {
  for (const [from, to] of [
    ['/workbench/ops/job/j1', '/workbench/ops/w/personal/job/j1'],
    ['/workbench/ops/executions/e1?oid=o1', '/workbench/ops/w/personal/executions/e1?oid=o1'],
    ['/workbench/ops/command/c1/update', '/workbench/ops/w/personal/command/c1/update'],
    ['/workbench/ops/playbook/create', '/workbench/ops/w/personal/playbook/create'],
    ['/workbench/ops/templates', '/workbench/ops/w/personal/templates'],
    ['/workbench/ops/adhoc', '/workbench/ops/w/personal/quick-job'],
    ['/workbench/ops/workspace', '/workbench/ops/w/personal/settings'],
    ['/workbench/ops/library', '/workbench/ops?tab=library'],
    ['/workbench/ops/approvals', '/workbench/ops?tab=approvals']
  ]) {
    const router = await setup(from)
    assert.equal(router.currentRoute.value.fullPath, to, from)
  }
  const router = await setup('/workbench/ops/library')
  assert.equal(router.currentRoute.value.name, 'JobCenterHome')
})

test('switching organizations inside a workspace lands on the home', async () => {
  // orgUtil.changeOrg cuts the path at the first id: /workbench/ops/w/<id>/job → /workbench/ops/w/
  const router = await setup('/workbench/ops/w/')
  assert.equal(router.currentRoute.value.name, 'JobCenterHome')
  // Ids that are neither a UUID nor `personal` are not workspaces.
  assert.equal(router.resolve('/workbench/ops/w/nope/job').matched.length, 0)
})

test('team-only tabs are marked', () => {
  const shell = jobCenter.children.find((route) => route.path.startsWith('w/:workspaceId'))
  const teamOnly = shell.children.filter((route) => route.meta.opsTeamOnly).map((r) => r.name)
  assert.deepEqual(teamOnly, ['OpsWorkspacePool', 'OpsWorkspaceMembers'])
  const roots = shell.children.filter((route) => route.meta.opsTabRoot).map((r) => r.meta.opsTab)
  assert.deepEqual(roots, ['overview', 'job', 'templates', 'executions', 'pool', 'members', 'settings'])
})
