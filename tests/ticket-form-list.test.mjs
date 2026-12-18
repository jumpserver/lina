import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { compileFunction } from 'node:vm'
import { parse } from '@vue/compiler-sfc'

async function component(path, deps) {
  const source = await readFile(
    new URL(`../src/views/tickets/${path}.vue`, import.meta.url),
    'utf8'
  )
  const script = parse(source)
    .descriptor.script.content.replace(/^import .*$/gm, '')
    .replace('export default', 'return')
  return compileFunction(script, Object.keys(deps))(...Object.values(deps))
}

const my = await component('MyTicketList', {
  mapGetters: () => ({}),
  toSafeLocalDateStr: (date) => (typeof date === 'string' ? date : '2026-12-18 16:00:00'),
  BaseTicketList: {},
  TicketTypeDrawer: {},
  getTicketCreateRoute: (type) =>
    type === 'apply_asset'
      ? { name: 'RequestAssetPermTicketCreateUpdate' }
      : { name: 'PluginTicketCreate', query: { type } }
})
const list = await component('components/TicketFormList', {
  ListTable: {},
  DetailFormatter: {},
  toSafeLocalDateStr: String,
  getTicketTypeLabel: (type) => type.label
})

test('opening a saved form preserves its organization, form and type, marking only template edits', () => {
  const routes = []
  const vm = { $router: { push: (route) => routes.push(route) } }
  const form = { id: 'form-1', type: 'view_secret', org_id: 'org-2' }
  my.methods.selectForm.call(vm, form, false)
  my.methods.selectForm.call(vm, form, true)
  my.methods.selectForm.call(vm, { ...form, type: 'apply_asset' }, false)
  const query = { type: form.type, oid: form.org_id, form_id: form.id }
  assert.deepEqual(routes, [
    { name: 'PluginTicketCreate', query },
    { name: 'PluginTicketCreate', query: { ...query, edit_template: '1' } },
    { name: 'RequestAssetPermTicketCreateUpdate', query: { oid: form.org_id, form_id: form.id } }
  ])
})

test('reactivation refreshes the draft count and a stale request cannot restore deleted drafts', async () => {
  const requests = []
  const vm = {
    ...my.data(),
    $axios: {
      get: (_, { params }) => {
        assert.deepEqual(params, { kind: 'draft', limit: 3 })
        return new Promise((resolve) => requests.push(resolve))
      }
    }
  }
  vm.loadRecentDrafts = my.methods.loadRecentDrafts.bind(vm)
  my.activated.call(vm)
  const refreshed = vm.loadRecentDrafts()
  requests[1]({ count: 0, results: [] })
  await refreshed
  requests[0]({ count: 1, results: [{ id: 'deleted' }] })
  await Promise.resolve()
  assert.equal(vm.draftCount, 0)
  assert.deepEqual(vm.recentDrafts, [])
})

test('the split action creates tickets, resumes recent drafts and opens the full drawer', () => {
  const draft = {
    id: 'first',
    type: 'apply_asset',
    title: '巡检'.repeat(128),
    date_updated: '2026-12-18 14:08:10'
  }
  const vm = {
    ...my.data(),
    $hasPerm: (perm) => perm === 'tickets.view_ticket',
    $t: (key) => key,
    ticketTypes: [{ type: draft.type, self_service: true }],
    draftCount: 7,
    recentDrafts: [
      draft,
      { id: 'second', type: 'removed', title: '', date_updated: '2026-12-16 09:00:00' }
    ],
    selectForm: (form) => assert.equal(form, draft)
  }
  const { onCreate, moreCreates } = my.computed.extraTicketAction.call(vm)
  assert.equal(moreCreates.split, true)
  assert.equal(moreCreates.has, true)
  onCreate()
  assert.equal(vm.drawer, 'apply')
  const [first, second, all] = moreCreates.dropdown
  assert.equal(first.group, 'TicketRecentDrafts')
  assert.equal(first.title, draft.title)
  assert.equal(first.showOverflowTooltip, true)
  assert.equal(first.suffix, '14:08')
  assert.equal(first.can, true)
  first.callback()
  assert.equal(second.title, 'TicketUntitled')
  assert.equal(second.suffix, '2026-12-16')
  assert.equal(second.can, false)
  assert.equal(all.title, 'TicketViewAllDrafts (7)')
  all.callback()
  assert.equal(vm.drawer, 'drafts')
})

test('an empty or failed draft query keeps the full drawer accessible without stale entries', async () => {
  const vm = {
    ...my.data(),
    $hasPerm: () => true,
    $t: (key) => key,
    $axios: {
      get: async () => {
        throw new Error('Unavailable')
      }
    },
    draftCount: 0
  }
  const options = () => my.computed.extraTicketAction.call(vm).moreCreates.dropdown
  assert.equal(options().length, 1)
  assert.equal(options()[0].title, 'TicketViewAllDrafts (0)')
  vm.recentDrafts = [{ id: 'stale' }]
  await my.methods.loadRecentDrafts.call(vm)
  assert.equal(options().length, 1)
  assert.equal(options()[0].title, 'TicketViewAllDrafts')
  options()[0].callback()
  assert.equal(vm.drawer, 'drafts')
})

function savedList(kind, plugins = []) {
  const vm = { kind, plugins, $t: (key) => key }
  for (const [name, method] of Object.entries(list.methods)) vm[name] = method.bind(vm)
  vm.isTemplate = list.computed.isTemplate.call(vm)
  Object.assign(vm, list.data.call(vm))
  vm.tableConfig = list.computed.tableConfig.call(vm)
  vm.config = vm.tableConfig
  return vm
}

test('shared lists keep draft and template columns, search and selection independent', () => {
  const row = { type: 'view_secret', title: 'Request', name: 'Saved' }
  const plugins = [{ type: row.type, label: 'View secret' }]
  const draft = savedList('draft', plugins)
  const template = savedList('template', plugins)
  assert.notEqual(draft.config.name, template.config.name)
  for (const vm of [draft, template]) {
    const key = vm.isTemplate ? 'name' : 'title'
    const events = []
    vm.$emit = (...args) => events.push(args)
    assert.equal(vm.config.url, '/api/v1/tickets/ticket-forms/')
    assert.deepEqual(vm.config.extraQuery, { kind: vm.kind })
    assert.equal(vm.config.hasSelection, true)
    assert.equal(vm.headerActions.hasMoreActions, true)
    assert.equal(vm.headerActions.hasBulkDelete, true)
    assert.equal(vm.headerActions.canBulkDelete, true)
    assert.equal(vm.config.persistSelection, false)
    assert.equal(vm.headerActions.searchConfig.getUrlQuery, false)
    assert.equal(vm.headerActions.searchConfig.alignFieldMenuRight, true)
    assert.deepEqual(vm.config.columns, [key, 'type', 'org_name', 'date_updated', 'actions'])
    const columns = vm.config.columnsMeta
    assert.equal(columns[key].width, 152)
    assert.equal(columns[key].showOverflowTooltip.popperStyle.overflowWrap, 'anywhere')
    const title = columns[key].formatterArgs
    const actions = columns.actions.formatterArgs
    assert.equal(title.getTitle({ row }), row[key])
    assert.equal(columns.type.formatter(row), 'View secret')
    assert.equal(actions.canUpdate({ row }), true)
    assert.equal(actions.hasClone, false)
    title.onClick({ row })
    actions.onUpdate({ row })
    assert.deepEqual(events, [
      ['select', row, false],
      ['select', row, vm.isTemplate]
    ])
    const use = actions.extraActions[0]
    assert.equal(use.has, vm.isTemplate)
    if (vm.isTemplate) {
      use.callback({ row })
      assert.deepEqual(events.at(-1), ['select', row, false])
    }
  }
})

test('unavailable forms cannot be opened but can still be deleted', () => {
  const row = { type: 'removed', title: '' }
  const columns = savedList('draft').config.columnsMeta
  assert.equal(columns.title.formatterArgs.getTitle({ row }), 'TicketUntitled')
  assert.equal(columns.title.formatterArgs.can({ row }), false)
  assert.equal(columns.type.formatter(row), 'TicketTypeUnavailable')
  assert.equal(columns.actions.formatterArgs.canUpdate({ row }), false)
  assert.equal(columns.actions.formatterArgs.canDelete, true)
  const actions = savedList('template').config.columnsMeta.actions.formatterArgs
  assert.equal(actions.extraActions[0].can({ row }), false)
})

test('confirmed deletion corrects the shared table page before refreshing the filtered list', async () => {
  const calls = []
  const vm = savedList('draft')
  const row = { id: 'draft-1', title: 'Maintenance' }
  const payload = { row, reload: () => calls.push('reload') }
  vm.$refs = { table: { dataTable: { dataTable: { correctPage: () => calls.push('correct') } } } }
  vm.$axios = { delete: async (url) => calls.push(url) }
  vm.$emit = (event) => calls.push(event)
  vm.$message = { success: () => {} }
  vm.$confirm = async () => {
    throw new Error('cancel')
  }
  const remove = vm.config.columnsMeta.actions.formatterArgs.onDelete
  await remove(payload)
  assert.deepEqual(calls, [])
  vm.$confirm = async () => {}
  await remove(payload)
  assert.deepEqual(calls, ['/api/v1/tickets/ticket-forms/draft-1/', 'deleted', 'correct', 'reload'])
  assert.equal(vm.deleting, false)
})

test('More actions deletes only checked forms of the current kind and corrects the page', async () => {
  for (const kind of ['draft', 'template']) {
    const vm = savedList(kind)
    const calls = []
    vm.$refs = {
      table: { dataTable: { dataTable: { correctPage: (count) => calls.push(count) } } }
    }
    vm.$axios = { delete: async (url, config) => calls.push([url, config.data]) }
    vm.$emit = (event) => calls.push(event)
    await vm.headerActions.performBulkDelete([{ id: 'a' }, { id: 'b' }])
    assert.deepEqual(calls, [
      ['/api/v1/tickets/ticket-forms/', { kind, ids: ['a', 'b'] }],
      'deleted',
      2
    ])
  }
})

test('failed bulk deletion leaves the page and draft count unchanged', async () => {
  const vm = savedList('draft')
  vm.$axios = {
    delete: async () => {
      throw new Error('Not found')
    }
  }
  vm.$emit = () => assert.fail('unexpected deletion event')
  vm.$refs = {
    table: {
      dataTable: { dataTable: { correctPage: () => assert.fail('unexpected page change') } }
    }
  }
  await assert.rejects(vm.headerActions.performBulkDelete([{ id: 'missing' }]), /Not found/)
})

test('draft and template searches offer the displayed text field and available ticket types only', async () => {
  const metadata = {
    search: { operators: ['icontains_any'] },
    filters: {
      id: { type: 'uuid' },
      name: { type: 'string', operators: ['icontains', 'exact'] },
      title: { type: 'string', operators: ['icontains', 'exact'] },
      type: { type: 'choice', operators: ['exact', 'in'], choices: [{ value: 'login_confirm' }] }
    }
  }
  const url = '/api/v1/tickets/ticket-forms/?display=1'
  for (const kind of ['template', 'draft']) {
    const vm = savedList(kind, [{ type: 'change_secret', label: 'Change secret' }])
    vm.$store = {
      dispatch: async (action, args) => {
        assert.equal(action, 'common/getUrlMeta')
        assert.equal(args.url, url)
        return metadata
      }
    }
    const field = kind === 'template' ? 'name' : 'title'
    const result = await vm.getMetadata(url)
    assert.deepEqual(Object.keys(result.filters), [field, 'type'])
    assert.equal(result.filters[field].label, kind === 'template' ? 'TicketTemplateName' : 'Title')
    assert.deepEqual(result.filters[field].operators, ['icontains', 'exact'])
    assert.equal(result.filters.type.label, 'TicketType')
    assert.deepEqual(result.filters.type.choices, [
      { value: 'change_secret', label: 'Change secret' }
    ])
    assert.deepEqual(result.search, metadata.search)
  }
  assert.deepEqual(metadata.filters.type.choices, [{ value: 'login_confirm' }])
})
