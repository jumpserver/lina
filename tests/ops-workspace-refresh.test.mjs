import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import * as workspace from '../src/utils/jms/opsWorkspace.js'
import { getRequestOrgId } from '../src/utils/requestOrg.js'

const source = (
  await readFile(new URL('../src/store/modules/opsWorkspace.js', import.meta.url), 'utf8')
)
  .replace(/^import[\s\S]*?from ['"][^'"]+['"]\s*$/gm, '')
  .replace('export const', 'const')
  .replace('export default', 'return')
const team = { id: '210ebc88-2da6-4339-952c-889bd718f796', type: 'team' }

function setup(get) {
  const saved = []
  const route = { path: '/jobs/scripts', query: { tab: 'scripts' }, matched: [{}] }
  const imports = {
    ...workspace,
    getRequestOrgId,
    request: { get },
    getRouter: () => ({ currentRoute: { value: route } }),
    preferenceStorage: { setItem: (key, value) => saved.push(value) },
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
  return { ...context, saved }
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

test('opening a workspace from all jobs keeps the collection in browser history', async () => {
  const ctx = setup(() => assert.fail('unexpected reload'))
  ctx.state.currentRef = 'personal'
  const result = await ctx.dispatch('enter', {
    from: { path: '/jobs/all', matched: [{}], meta: { joined: true } },
    to: { path: '/jobs/job-templates/create', meta: { sectionNav: true }, query: { workspace: team.id, type: 'playbook' } }
  })
  assert.equal(ctx.state.currentRef,team.id)
  assert.deepEqual(result,{path:'/jobs/job-templates/create',query:{type:'playbook'},hash:'',replace:false})
})
