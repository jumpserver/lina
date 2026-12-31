import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { compileFunction } from 'node:vm'
import { parse } from '@vue/compiler-sfc'

const path = new URL('../src/views/tickets/TicketFlow/TicketFlow.vue', import.meta.url)
const { descriptor } = parse(await readFile(path, 'utf8'))
const component = compileFunction(
  descriptor.script.content.replace(/^import .*$/gm, '').replace('export default', 'return'),
  ['GenericListPage', 'DetailFormatter']
)({}, {})

function actions(currentOrg, grants) {
  const { tableConfig, headerActions } = component.data.call({
    $store: { getters: { currentOrg } },
    $hasPerm: (permission) => grants.includes(permission)
  })
  const rowActions = tableConfig.columnsMeta.actions.formatterArgs
  return {
    single: (row) => rowActions.hasDelete && rowActions.canDelete({ row }),
    bulk: (selectedRows) => headerActions.hasBulkDelete({ selectedRows })
  }
}

const local = { org_id: 'org-A' }
const inherited = { org_id: 'root' }
const org = { id: 'org-A', is_root: false }

test('an organization can delete its own flows but cannot mix in inherited flows', () => {
  const { single, bulk } = actions(org, ['tickets.delete_ticketflow'])
  assert.equal(single(local), true)
  assert.equal(single(inherited), false)
  assert.equal(bulk([local, { org_id: org.id }]), true)
  assert.equal(bulk([local, inherited]), false)
})

test('ticket flow edit permission alone cannot delete flows', () => {
  const { single, bulk } = actions(org, ['tickets.change_ticketflow'])
  assert.equal(single(local), false)
  assert.equal(bulk([local]), false)
})

test('the root organization can delete global and organization flows', () => {
  const { single, bulk } = actions({ id: 'root', is_root: true }, ['tickets.delete_ticketflow'])
  assert.equal(single(inherited), true)
  assert.equal(bulk([local, inherited]), true)
})
