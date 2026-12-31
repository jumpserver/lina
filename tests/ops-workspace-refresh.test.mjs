import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createMemoryHistory, createRouter } from 'vue-router'
import * as workspace from '../src/utils/jms/opsWorkspace.js'
import { getRequestOrgId } from '../src/utils/requestOrg.js'

const source = (
  await readFile(new URL('../src/store/modules/opsWorkspace.js', import.meta.url), 'utf8')
)
  .replace(/^import[\s\S]*?from ['"][^'"]+['"]\s*$/gm, '')
  .replace('export const', 'const')
  .replace('export default', 'return')
const team = { id: '210ebc88-2da6-4339-952c-889bd718f796', type: 'team', slug: 'devops', org_id: 'A' }

function setup(get) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/jobs/overview', name: 'JobConsoleOverview', component: {}, meta: { joined: true } },
      { path: '/jobs/quick', alias: '/jobs/w/:workspaceSlug?/quick', name: 'QuickRunWorkspace',
        component: {}, meta: { sectionNav: true } },
      ...['job-templates', 'executions', 'scripts', 'settings'].map(section => {
        const path = '/jobs/' + section + '/:rest(.*)*'
        return {
          path, alias: workspace.workspacePath(path, ':workspaceSlug?'),
          component: {}, meta: { sectionNav: true }
        }
      })
    ]
  })
  const saved = []
  const imports = {
    ...workspace,
    getRequestOrgId,
    request: { get },
    getRouter: () => router,
    preferenceStorage: { getItem: () => null, setItem: (key, value) => saved.push(value) },
    message: { warning() {} },
    i18n: { global: { t: (key) => key } },
    location: {},
    setTimeout() {}
  }
  const store = new Function(...Object.keys(imports), source)(...Object.values(imports))
  const context = {
    state: store.state,
    rootGetters: { currentOrg: { id: 'A' } },
    rootState: { users: { profile: { id: 'me' } } },
    dispatch: (action, data) => store.actions[action](context, data),
    commit: (name, data) => store.mutations[name](store.state, data)
  }
  Object.assign(store.state, { loaded: true, orgId: 'A', currentRef: team.id, workspaces: [team] })
  router.beforeEach((to, from) => context.dispatch('enter', { to, from }))
  router.afterEach((to, _, failure) => {
    if (!failure && to.meta.workspaceRef) context.dispatch('activate', to.meta)
  })
  return { ...context, saved, router }
}

test('a timeout or 503 during workspace revalidation retains the selected team and cached list', async () => {
  for (const error of [new Error('timeout'), { response: { status: 503 } }]) {
    const ctx = setup(async () => {
      throw error
    })
    await ctx.dispatch('revalidate')
    assert.equal(ctx.state.currentRef, team.id)
    assert.deepEqual(ctx.state.workspaces, [team])
    assert.deepEqual(ctx.saved, [])
    ctx.state.loaded = false
    await ctx.dispatch('load')
    assert.equal(ctx.state.loaded, false)
  }
})

test('a missing joined team switches to personal only on confirmed loss of access', async () => {
  for (const status of [200, 403, 404, 503]) {
    const ctx = setup(async (url) => {
      if (!url.includes(team.id)) return []
      if (status === 200) return team
      throw { response: { status } }
    })
    await ctx.dispatch('revalidate')
    const missing = status === 403 || status === 404
    assert.equal(ctx.state.currentRef, missing ? 'personal' : team.id)
    assert.deepEqual(ctx.saved, missing ? ['personal'] : [])
  }
})

function historyMove(router, direction) {
  return new Promise(resolve => {
    const remove = router.afterEach(() => {
      remove()
      resolve()
    })
    router.go(direction)
  })
}

test('cross-workspace job creation reaches the selected list without leaking drawer state into its URL', async () => {
  const { router, state } = setup(() => assert.fail('unexpected lookup'))
  state.currentRef = 'personal'
  await router.push('/jobs/overview')
  await router.push({
    path: '/jobs/job-templates', query: { workspace: team.id }, state: { createJobType: 'playbook' }
  })
  assert.equal(router.currentRoute.value.fullPath, '/jobs/w/devops/jobs')
  assert.equal(state.currentRef, team.id)
  assert.equal(router.options.history.state.createJobType, 'playbook')
})

test('entering jobs from a different view resolves the team in the destination organization', async () => {
  const destination = { ...team, id: 'other', org_id: 'B' }
  const ctx = setup(async (url, config) => {
    assert.equal(config.headers['X-JMS-ORG'], 'B')
    return [destination]
  })
  ctx.rootGetters.currentOrgIsRoot = true
  const to = ctx.router.resolve('/jobs/w/devops/jobs')
  to.meta.workspaceOrg = { id: 'B', is_root: false }
  assert.equal(await ctx.dispatch('enter', { to }), true)
  assert.equal(to.meta.workspaceRef, 'other')
  assert.equal(ctx.rootGetters.currentOrg.id, 'A')
})

test('legacy UUID links, back/forward, and refresh resolve the workspace from the URL', async () => {
  const ctx = setup(() => assert.fail('unexpected lookup'))
  const { router, state } = ctx
  state.currentRef = 'personal'
  await router.push('/jobs/overview')
  await router.push('/jobs/job-templates/create?workspace=' + team.id + '&type=playbook#edit')
  const target = '/jobs/w/devops/jobs/create?type=playbook#edit'
  assert.equal(router.currentRoute.value.fullPath, target)
  assert.equal(state.currentRef, team.id)
  await historyMove(router, -1)
  assert.equal(router.currentRoute.value.path, '/jobs/overview')
  await historyMove(router, 1)
  assert.equal(router.currentRoute.value.fullPath, target)
  await router.push('/jobs/w/personal/jobs')
  assert.equal(state.currentRef, 'personal')
  await historyMove(router, -1)
  assert.equal(state.currentRef, team.id)
  await historyMove(router, 1)
  assert.equal(state.currentRef, 'personal')
  const fresh = setup(() => assert.fail('unexpected lookup'))
  fresh.state.currentRef = 'personal'
  await fresh.router.push(target)
  assert.equal(fresh.state.currentRef, team.id)
  assert.equal(workspace.workspaceHeaderForRoute(fresh.router.currentRoute.value, 'personal'), team.id)
  assert.equal(state.currentRef, 'personal')
})

test('a cancelled or missing workspace never activates a different team', async () => {
  const ctx = setup(async () => { throw { response: { status: 404 } } })
  await ctx.router.push('/jobs/w/personal/jobs')
  const remove = ctx.router.beforeEach(() => false)
  await ctx.router.push('/jobs/w/devops/jobs')
  assert.equal(ctx.state.currentRef, 'personal')
  remove()
  await ctx.router.push('/jobs/w/gone/settings')
  assert.equal(ctx.router.currentRoute.value.path, '/jobs/overview')
  assert.equal(ctx.state.currentRef, 'personal')
})

test('root links distinguish equal slugs across organizations and look up unjoined teams', async () => {
  const other = { ...team, id: '5667e556-0eb0-4691-9b02-990114ac30ad', org_id: 'B' }
  const ctx = setup(async (url, config) => {
    assert.ok(url.endsWith('/by-slug/devops/'))
    assert.equal(config.workspace, false)
    assert.equal(config.params.org_id, 'B')
    return other
  })
  ctx.rootGetters.currentOrgIsRoot = true
  await ctx.router.push('/jobs/w/devops/jobs?workspace_org=B')
  assert.equal(ctx.state.currentRef, other.id)
  await ctx.router.push('/jobs/w/devops/jobs?workspace_org=A')
  assert.equal(ctx.state.currentRef, team.id)
})

test('global quick run prefers personal regardless of last workspace, explicit switches are scoped', async () => {
  const { router, state } = setup(() => assert.fail('unexpected lookup'))
  const capabilities = { ops: { quick_run: true } }
  state.workspaces = [{ ...team, capabilities }, { type: 'personal', capabilities }]
  await router.push('/jobs/quick?oid=A')
  assert.equal(router.currentRoute.value.fullPath, '/jobs/w/personal/quick?oid=A')
  assert.equal(state.currentRef, 'personal')
  assert.equal(workspace.workspaceHeaderForRoute(router.currentRoute.value, team.id), '')
  await router.push('/jobs/w/devops/quick?tab=file')
  assert.equal(router.currentRoute.value.fullPath, '/jobs/w/devops/quick?tab=file&oid=A')
  assert.equal(state.currentRef, team.id)
  assert.equal(workspace.workspaceHeaderForRoute(router.currentRoute.value, 'personal'), team.id)
  await router.push({ name: 'QuickRunWorkspace' })
  assert.equal(state.currentRef, 'personal')
})

test('quick run only falls back on the global shortcut, never on an unauthorized explicit target', async () => {
  const { router, state } = setup(() => assert.fail('unexpected lookup'))
  state.workspaces = [{ type: 'personal' }, { ...team, capabilities: { ops: { quick_run: true } } }]
  await router.push('/jobs/quick')
  assert.equal(router.currentRoute.value.path, '/jobs/w/devops/quick')
  await router.push('/jobs/w/personal/quick')
  assert.equal(router.currentRoute.value.name, 'JobConsoleOverview')
  state.workspaces = [team]
  await router.push('/jobs/quick')
  assert.equal(router.currentRoute.value.name, 'JobConsoleOverview')
})
