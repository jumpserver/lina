import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import * as Vue from 'vue'
import { compileScript, parse } from '@vue/compiler-sfc'
import { transformSync } from 'esbuild'

async function setupAudit(t, filename, kind = 'actions') {
  const source = await readFile(
    new URL(`../src/views/audits/AgentAudit/${filename}`, import.meta.url),
    'utf8'
  )
  const script = compileScript(parse(source).descriptor, { id: 'agent-audit-i18n' })
  const dependencies = {
    vue: { ...Vue, onMounted() {}, onActivated() {}, onDeactivated() {}, onBeforeUnmount() {} },
    'vue-router': { useRoute: () => ({ params: {}, query: {} }), useRouter: () => ({}) },
    vuex: { useStore: () => ({ getters: { currentOrg: { id: 'org-id' } } }) },
    'vue-i18n': { useI18n: () => ({ t: (key) => key }) },
    '@/utils/common/index': { copy: (text) => text },
    '@/utils/request': async () => ({ filters: { asset_id: {}, protocol: {} } }),
    '@/utils/jms/permission': { hasPermission: () => false }
  }
  const module = { exports: {} }
  new Function(
    'module',
    'exports',
    'require',
    transformSync(script.content, { format: 'cjs' }).code
  )(module, module.exports, (id) => dependencies[id] || {})
  const scope = Vue.effectScope()
  t.after(() => scope.stop())
  return scope.run(() => module.exports.default.setup({ kind }, { expose() {} }))
}

test('Agent audit links and details use localized labels while retaining raw values', async (t) => {
  const row = {
    id: 'action-id',
    kind: 'execute_command',
    kind_display: '执行命令',
    status: 'succeeded',
    status_display: '成功'
  }
  const list = await setupAudit(t, 'List.vue')
  const title = list.columnsMeta.value.kind.formatterArgs.getTitle
  assert.equal(title({ row }), '执行命令')
  assert.equal(title({ row: { kind: 'future_operation' } }), 'future_operation')
  const detail = await setupAudit(t, 'index.vue')
  detail.item.value = row
  const values = Object.fromEntries(detail.detailItems.value.map(({ key, value }) => [key, value]))
  assert.equal(values.Operation, '执行命令')
  assert.equal(values.Status, '成功')
  assert.equal(row.kind, 'execute_command')
  assert.equal(row.status, 'succeeded')
})

test('Only Agent sessions hide the raw account filter and duplicate ID column', async (t) => {
  const sessions = await setupAudit(t, 'List.vue', 'sessions')
  assert.deepEqual(sessions.headerActions.value.searchConfig.excludeFields, ['account'])
  const { filters } = await sessions.tableMetadata('sessions')
  assert.deepEqual(filters.asset_id.operators, ['exact', 'in'])
  assert.deepEqual(filters.protocol.operators, ['exact', 'in'])
  assert.deepEqual(sessions.tableConfig.value.columnsExclude, ['id'])
  const row = { id: 'session-id' }
  const { operation, actions } = sessions.columnsMeta.value
  assert.equal(operation.formatterArgs.getTitle({ row }), row.id)
  const visible = actions.formatterArgs.extraActions.filter((action) => action.has !== false)
  assert.deepEqual(
    visible.map((action) => action.name),
    ['copy']
  )
  assert.equal(visible[0].callback({ row }), row.id)

  const standalone = await setupAudit(t, 'List.vue', 'actions')
  assert.deepEqual(standalone.headerActions.value.searchConfig.excludeFields, [])
  assert.deepEqual(standalone.tableConfig.value.columnsExclude, [])
  assert.equal((await standalone.tableMetadata('actions')).filters.protocol.operators, undefined)
})

test('Agent sessions show captured target names and a dash when names are missing', async (t) => {
  const list = await setupAudit(t, 'List.vue', 'sessions')
  for (const field of ['asset_id', 'asset_address', 'account']) {
    assert.ok(list.tableConfig.value.columnsShow.default.includes(field))
    assert.equal(list.columnsMeta.value[field].sortable, false)
  }
  const detail = await setupAudit(t, 'index.vue', 'sessions')
  const row = {
    asset_id: 'asset-id',
    account: 'account-id',
    asset_name: 'Linux server',
    asset_address: '192.0.2.2',
    account_name: 'Administrator'
  }
  assert.equal(list.columnsMeta.value.asset_id.formatter(row), row.asset_name)
  assert.equal(list.columnsMeta.value.account.formatter(row), row.account_name)
  detail.item.value = row
  const values = () =>
    Object.fromEntries(detail.detailItems.value.map(({ key, value }) => [key, value]))
  assert.equal(values().AssetName, row.asset_name)
  assert.equal(values().Address, row.asset_address)
  assert.equal(values().Account, row.account_name)
  delete row.asset_name
  delete row.account_name
  detail.item.value = { ...row }
  assert.equal(list.columnsMeta.value.asset_id.formatter(row), '-')
  assert.equal(list.columnsMeta.value.account.formatter(row), '-')
  assert.equal(values().AssetName, '-')
  assert.equal(values().Account, '-')
})
