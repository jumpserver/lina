import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { compileFunction } from 'node:vm'
import * as Vue from 'vue'
import { compileScript, parse } from '@vue/compiler-sfc'
import { transformSync } from 'esbuild'
import * as queryUtil from '../src/components/Table/DataTable/compenents/el-data-table/utils/query.js'

function loadComponent(script, dependencies) {
  const module = { exports: {} }
  const { code } = transformSync(script.content, { format: 'cjs' })
  const load = compileFunction(code, ['module', 'exports', 'require'])
  load(module, module.exports, (id) => dependencies[id] || {})
  return module.exports.default
}

async function loadTableComponent(path, dependencies = {}) {
  const source = await readFile(
    new URL(`../src/components/Table/${path}.vue`, import.meta.url),
    'utf8'
  )
  return loadComponent(parse(source).descriptor.script, dependencies)
}

async function setupAudit(t, filename, kind = 'actions', sessionId = '', request) {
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
    '@/utils/common/index': {
      copy: (text) => text,
      newURL: (url) => new URL(url, 'http://localhost')
    },
    '@/utils/request': request ?? (async () => ({ filters: { asset_id: {}, protocol: {} } })),
    '@/utils/jms/permission': { hasPermission: () => false }
  }
  const component = loadComponent(script, dependencies)
  const scope = Vue.effectScope()
  t.after(() => scope.stop())
  return scope.run(() => component.setup({ kind, sessionId }, { expose() {} }))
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
  assert.equal(standalone.isSessionActions.value, false)
  assert.deepEqual(standalone.headerActions.value.searchConfig.excludeFields, ['command'])
  assert.deepEqual(standalone.tableConfig.value.columnsExclude, [])
  for (const list of [sessions, standalone]) {
    assert.equal(list.tableConfig.value.request, undefined)
    assert.equal(list.tableConfig.value.loadErrorMessage, undefined)
    assert.equal(list.tableConfig.value.columnOrder, undefined)
    assert.ok(!list.tableConfig.value.columns.includes('command'))
  }
  assert.equal((await standalone.tableMetadata('actions')).filters.protocol.operators, undefined)
})

test('Only session actions offer Command in the common search field list', async (t) => {
  const auto = await loadTableComponent('AutoDataSearch/index', {
    '@/api/common': { getFilterMeta: (meta) => meta.filters, getSearchMeta: () => ({}) }
  })
  const filters = {
    session_id: { type: 'uuid', operators: ['exact', 'in'] },
    command: { type: 'string', label: 'Command', custom: true, operators: ['icontains'] },
    status: { type: 'choice' }
  }
  async function optionsFor(sessionId) {
    const list = await setupAudit(t, 'List.vue', 'actions', sessionId, async () => ({ filters }))
    const search = {
      ...auto.data(),
      ...auto.methods,
      ...list.headerActions.value.searchConfig,
      singleChoiceFields: [],
      fieldLabels: {},
      getTableMetadata: () => list.tableMetadata(list.tableConfig.value.url)
    }
    await search.genericOptions()
    return search.internalOptions
  }
  assert.deepEqual(
    (await optionsFor('')).map((field) => field.value),
    ['session_id', 'status']
  )
  const options = await optionsFor('session-id')
  assert.deepEqual(
    options.map((field) => field.value),
    ['command', 'status']
  )

  const tag = await loadTableComponent('TagSearch/index')
  const search = { ...tag.methods, options, defaultFilterKey: 'search', filterTags: {} }
  search.applyConditions([{ key: 'status', operator: 'exact', value: 'succeeded' }])
  const command = 'echo a+b | head && echo 100%'
  search.filterKey = 'command'
  search.filterValue = command
  search.filterOperator = search.getDefaultOperator('command', command)
  search.handleConfirm({ keepFieldMenuOpen: true })
  assert.deepEqual(tag.computed.filterMaps.call(search), { status: 'succeeded', command })
  search.handleTagClose(search.getConditionStorageKey('command', 'icontains'))
  assert.deepEqual(tag.computed.filterMaps.call(search), { status: 'succeeded' })
})

test('Agent session actions always show the command next to the operation, even with saved columns', async (t) => {
  const scoped = await setupAudit(t, 'List.vue', 'actions', 'current', async (config) => config)
  const { columnsShow, columnsMeta, request, url, axiosConfig } = scoped.tableConfig.value
  assert.equal(scoped.tableConfig.value.columnOrder, 'configured')
  assert.deepEqual(columnsShow.default.slice(0, 2), ['kind', 'command'])
  assert.ok(columnsShow.min.includes('command'), 'saved columns must not hide the command')
  assert.equal(columnsMeta.command.label, 'Command')
  assert.equal(columnsMeta.command.showOverflowTooltip, true)
  assert.equal(columnsMeta.command.sortable, false)
  const result = await request(url, axiosConfig)
  const { searchParams } = new URL(result.url, 'http://localhost')
  assert.equal(searchParams.get('session_id'), 'current')
  assert.equal(searchParams.get('include_command'), '1')
  assert.equal(searchParams.has('command'), false)
})

test('Saved action filters cannot replace the current Agent session', async (t) => {
  const scoped = await setupAudit(t, 'List.vue', 'actions', 'current', async (config) => config)
  const command = 'echo a+b && echo 100%'
  const { url, request, axiosConfig } = scoped.tableConfig.value
  assert.equal(url, '/api/v1/terminal/agent/audit/actions/')
  assert.deepEqual(scoped.tableConfig.value.extraQuery, { session_id: 'current' })
  const signal = new AbortController().signal
  const result = await request(
    `${url}?command=${encodeURIComponent(command)}&session_id=other&session_id__in=other,third&status=succeeded&offset=20`,
    { ...axiosConfig, signal }
  )
  const { searchParams } = new URL(result.url, 'http://localhost')
  assert.deepEqual(searchParams.getAll('session_id'), ['current'])
  assert.equal(searchParams.has('session_id__in'), false)
  assert.equal(searchParams.get('include_command'), '1')
  assert.equal(searchParams.get('command'), command)
  assert.equal(searchParams.get('status'), 'succeeded')
  assert.equal(searchParams.get('offset'), '20')
  assert.equal(result.headers['X-JMS-ORG'], 'org-id')
  assert.equal(result.signal, signal)
})

test('A failed Agent session command search clears old rows and enables retry', async (t) => {
  const failure = new Error('Search failed')
  const scoped = await setupAudit(t, 'List.vue', 'actions', 'current', async () => {
    throw failure
  })
  const { methods } = await loadTableComponent('DataTable/compenents/el-data-table/el-data-table', {
    './utils/query': queryUtil
  })
  const table = {
    ...methods,
    ...scoped.tableConfig.value,
    getQuery: () => ({ ...scoped.tableConfig.value.extraQuery, command: 'select' }),
    $refs: {},
    $emit: t.mock.fn(),
    listRequestId: 0,
    data: [{ id: 'old' }],
    total: 1
  }
  await table.getListFromRemote({ loading: false })
  assert.deepEqual(table.data, [])
  assert.equal(table.total, 0)
  assert.equal(table.loadFailed, true)
  assert.equal(table.loadErrorMessage, 'LoadFailed')
  assert.deepEqual(table.$emit.mock.calls[0].arguments, ['error', failure])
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
