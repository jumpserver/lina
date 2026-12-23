import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse, compileScript } from '@vue/compiler-sfc'
import { transformSync } from 'esbuild'
import * as Vue from 'vue'
import { ElTag } from 'element-plus'
import { renderToString } from 'vue/server-renderer'
import { createMemoryHistory, createRouter, RouterLink } from 'vue-router'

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

async function load(path, deps = {}) {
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
  const script = descriptor.script || compileScript(descriptor, { id: path })
  return evaluate(script.content).default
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

test('session commands keep the standard query and mark AI commands', async () => {
  const commands = await load('sessions/SessionDetail/SessionCommands.vue', {
    '../formatters': formatters
  })
  const config = (id) => commands.computed.tableConfig.call({ object: { id }, $t: t })
  assert.equal(config(null), null)
  const table = config('terminal')
  assert.equal(table.url, '/api/v1/terminal/commands/?session_id=terminal')
  assert.equal(table.columnsMeta.input.formatter, formatters.AIAuditFormatter)
  assert.deepEqual(table.columnsShow.default, ['expandCol', 'index', 'input', 'timestamp'])
})

test('session details and asset details require their own permissions', async () => {
  const list = await load('sessions/SessionList/BaseList.vue')
  for (const perm of ['terminal.view_session', 'assets.view_asset']) {
    const { tableConfig } = list.data.call({
      columnsExclude: [],
      extraMoreActions: [],
      $hasPerm: (key) => key === perm,
      $i18n: { locale: 'en' },
      $t: t
    })
    assert.equal(tableConfig.columnsMeta.number.formatterArgs.can, perm === 'terminal.view_session')
    assert.equal(tableConfig.columnsMeta.asset.formatterArgs.can, perm === 'assets.view_asset')
  }
})

test('only a manual recalculation of a finished session can update its command count', async (tc) => {
  const session = Vue.reactive({ id: 'session', is_finished: false, command_amount: 0 })
  const perms = Vue.reactive(['terminal.view_session', 'terminal.view_command'])
  const result = { command_amount: 3, has_command: true, previous_command_amount: 0 }
  const recalculateSessionCommandAmount = tc.mock.fn(async () => result)
  const emit = tc.mock.fn()
  const error = tc.mock.fn()
  const item = await load('sessions/SessionDetail/SessionCommandAmount.vue', {
    '@/composables/usePermission': {
      hasPerm: (required) => required.every((p) => perms.includes(p))
    },
    '@/api/sessions': { recalculateSessionCommandAmount },
    'element-plus': { ElMessage: { success() {}, error } },
    'vue-i18n': { useI18n: () => ({ t }) }
  })
  const state = item.setup({ session }, { emit, expose() {} })
  session.is_finished = true
  await state.recalculate()
  session.is_finished = false
  perms.push('terminal.change_session')
  await state.recalculate()
  assert.equal(recalculateSessionCommandAmount.mock.callCount(), 0)
  session.is_finished = true
  await Promise.all([state.recalculate(), state.recalculate()])
  assert.equal(recalculateSessionCommandAmount.mock.callCount(), 1)
  assert.deepEqual(recalculateSessionCommandAmount.mock.calls[0].arguments, ['session'])
  assert.deepEqual(emit.mock.calls[0].arguments, ['recalculated', result])
  recalculateSessionCommandAmount.mock.mockImplementation(async () => {
    throw { response: { data: { code: 'command_amount_lower' } } }
  })
  await state.recalculate()
  assert.equal(emit.mock.callCount(), 1)
  assert.equal(error.mock.calls[0].arguments[0], 'SessionCommandCount.Lower')
  assert.equal(state.loading.value, false)
})

test('conversation details link only to the bound session with permission', async (tcase) => {
  const canViewSession = Vue.ref(true)
  const page = await load('audits/ChatAIConversationAudit/index.vue', {
    vue: { ...Vue, onMounted() {}, onActivated() {}, onDeactivated() {}, onBeforeUnmount() {} },
    'vue-router': { useRoute: () => router.currentRoute.value, useRouter: () => router },
    'vue-i18n': { useI18n: () => ({ t }) },
    '@/utils/jms/permission': {
      hasPermission: (key) => key === 'terminal.view_session' && canViewSession.value
    }
  })
  const scope = Vue.effectScope()
  tcase.after(() => scope.stop())
  const state = scope.run(() => page.setup({}, { expose() {} }))
  assert.deepEqual(state.tableConfig.value.extraQuery, { session_id: 'filter' })
  assert.equal(state.sessionLink.value, null)
  state.selected.value = { session_id: 'bound' }
  assert.equal(state.sessionLink.value.title, 'bound')
  assert.deepEqual(state.sessionLink.value.to, {
    name: 'SessionDetail',
    params: { id: 'bound' },
    query: { oid: 'org' }
  })
  canViewSession.value = false
  assert.equal(state.sessionLink.value, null)
  await state.openDetail({ id: 'dialog' })
  assert.equal(router.currentRoute.value.query.session_id, 'filter')
  await router.push('/ai?session_id=filter&oid=org')
  await state.clearSessionFilter()
  assert.deepEqual(router.currentRoute.value.query, { oid: 'org' })
})
