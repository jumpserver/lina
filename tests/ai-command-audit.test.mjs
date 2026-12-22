import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse, compileScript, compileTemplate } from '@vue/compiler-sfc'
import { transformSync } from 'esbuild'
import * as Vue from 'vue'
import { ElTag } from 'element-plus'
import { renderToString } from 'vue/server-renderer'
import { createMemoryHistory, createRouter, RouterLink } from 'vue-router'

const viewAI = 'chat_ai.view_auditconversation'
const viewCommands = 'terminal.view_command'
const viewSessions = 'terminal.view_session'
const t = (key) => key
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/ai', name: 'ChatAIConversationAudit', component: {} },
    { path: '/ai/:id', name: 'ChatAIConversationAuditDetail', component: {} },
    { path: '/sessions/:id', name: 'SessionDetail', component: {} }
  ]
})
await router.push('/ai?session_id=filter&oid=org')

async function load(path, deps = {}, render = false) {
  const code = await readFile(new URL('../src/views/' + path, import.meta.url), 'utf8')
  function evaluate(source) {
    const mod = { exports: {} }
    new Function('module', 'exports', 'require', transformSync(source, { format: 'cjs' }).code)(
      mod,
      mod.exports,
      (id) => deps[id] || (id === 'vue' ? Vue : {})
    )
    return mod.exports
  }
  if (path.endsWith('.js')) return evaluate(code)
  const { descriptor } = parse(code)
  const component = evaluate(
    (descriptor.script || compileScript(descriptor, { id: path })).content
  ).default
  if (render) {
    component.render = evaluate(
      compileTemplate({ source: descriptor.template.content, id: path, filename: path }).code
    ).render
  }
  return component
}

const formatters = await load('sessions/formatters/index.js', {
  'vue-router': { RouterLink },
  'element-plus': { ElTag },
  '@/components/Table/TableFormatters/base': { props: ['row', 'cellValue'] }
})
function badge(row, allow = true) {
  const app = Vue.createSSRApp(formatters.AIAuditFormatter, {
    row,
    cellValue: row.input
  })
  app.use(router)
  Object.assign(app.config.globalProperties, { $t: t, $hasPerm: () => allow })
  return renderToString(app)
}

test('only AI commands link to the matching terminal, subject to audit access', async () => {
  const row = { session: 'terminal', org_id: 'source', user: 'alice - AI', input: 'ls' }
  assert.match(await badge(row), /href="\/ai\?session_id=terminal&amp;oid=source"/)
  const denied = await badge(row, false)
  assert.match(denied, /ChatAI/)
  assert.doesNotMatch(denied, /href/)
  assert.doesNotMatch(await badge({ ...row, session: '' }), /href/)
  for (const user of ['alice - AI user', 'alice', null])
    assert.equal(await badge({ ...row, user }), 'ls')
})

test('AI command links fall back to the current organization', async () => {
  const row = { session: 'terminal', user: 'alice - AI', input: 'ls' }
  assert.match(await badge(row), /href="\/ai\?session_id=terminal&amp;oid=org"/)
})

const table = (name) => ({ name, render: () => Vue.h('div', name) })
const commands = await load(
  'sessions/SessionDetail/SessionCommands.vue',
  {
    '../formatters': formatters,
    '@/components/Table/AutoDataTable': table('AutoDataTable'),
    '@/components/Table/ListTable': table('ListTable')
  },
  true
)
function config(aiOnly, id = 'terminal') {
  return commands.computed.tableConfig.call({ object: { id }, aiOnly, $t: t })
}

test('command columns preserve output and action labels and do not query a missing session', () => {
  assert.equal(config(true, null), null)
  const ai = config(true)
  assert.equal(ai.url, '/api/v1/terminal/commands/?session_id=terminal&ai_only=1')
  const action = ai.columns.find((col) => col.prop === 'risk_level')
  assert.equal(action.sortable, false)
  assert.equal(action.formatter({ risk_level: { value: 0, label: 'Accept' } }), 'Accept')
  const rejected = action.formatter({ risk_level: { value: 5, label: 'Reject' } })
  assert.equal(rejected.children, 'Reject')
  assert.equal(rejected.props.class, 'text-danger')
  assert.equal(config(false).columnsMeta.input.formatter, formatters.AIAuditFormatter)
  assert.deepEqual(config(false).columnsShow.default, ['expandCol', 'index', 'input', 'timestamp'])
})

test('only AI command tables bypass the parent list’s route sorting and use built-in pagination', async () => {
  for (const aiOnly of [true, false]) {
    const app = Vue.createSSRApp(commands, { object: { id: 'terminal' }, aiOnly })
    app.config.globalProperties.$t = t
    assert.equal(
      await renderToString(app),
      aiOnly ? '<div>AutoDataTable</div>' : '<div>ListTable</div>'
    )
    assert.equal(config(aiOnly).transformQuery, undefined)
  }
})

test('the conversation page checks both permissions and uses only the bound session', async (tcase) => {
  const perms = new Set([viewAI, viewCommands, viewSessions])
  const page = await load('audits/ChatAIConversationAudit/index.vue', {
    vue: { ...Vue, onMounted() {}, onActivated() {}, onDeactivated() {}, onBeforeUnmount() {} },
    'vue-router': { useRoute: () => router.currentRoute.value, useRouter: () => router },
    'vue-i18n': { useI18n: () => ({ t }) },
    '@/utils/jms/permission': {
      hasPermission: (keys) => [keys].flat().every((key) => perms.has(key))
    }
  })
  const scope = Vue.effectScope()
  tcase.after(() => scope.stop())
  const state = scope.run(() => page.setup({}, { expose() {} }))
  assert.deepEqual(state.tableConfig.value.extraQuery, { session_id: 'filter' })
  assert.equal(state.canViewCommands.value, false)
  assert.equal(state.sessionLink.value, null)
  state.selected.value = { session_id: 'bound' }
  assert.equal(state.canViewCommands.value, true)
  assert.equal(state.sessionLink.value.title, 'bound')
  assert.deepEqual(state.sessionLink.value.to, {
    name: 'SessionDetail',
    params: { id: 'bound' },
    query: { oid: 'org' }
  })
  for (const perm of [viewAI, viewCommands]) {
    perms.delete(perm)
    state.selected.value = { session_id: 'bound' }
    assert.equal(state.canViewCommands.value, false)
    perms.add(perm)
  }
  await state.openDetail({ id: 'dialog' })
  assert.equal(router.currentRoute.value.query.session_id, 'filter')
  await router.push('/ai?session_id=filter&oid=org')
  await state.clearSessionFilter()
  assert.deepEqual(router.currentRoute.value.query, { oid: 'org' })
})
