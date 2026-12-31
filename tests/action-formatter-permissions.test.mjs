import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import _ from 'lodash'

const directory = new URL('../src/components/Table/TableFormatters/', import.meta.url)
const base = parse(await readFile(new URL('base.vue', directory), 'utf8')).descriptor
const source = parse(await readFile(new URL('ActionsFormatter.vue', directory), 'utf8')).descriptor
const baseFormatter = new Function(base.script.content.replace('export default', 'return'))()
const formatter = new Function(
  'BaseFormatter',
  'Icon',
  '_',
  source.script.content.replace(/^import .*$/gm, '').replace('export default', 'return')
)(baseFormatter, {}, _)

// ListTable writes the localized reason (not `false`) into canUpdate/canClone when
// the user lacks the permission, so row actions must treat a string `can` as denied.
function cleanedActions(formatterArgs) {
  const view = {
    formatterArgsDefault: formatter.props.formatterArgsDefault.default(),
    col: { formatterArgs },
    row: { id: '1' },
    cellValue: null,
    tableData: [],
    reload: () => {},
    $t: (key) => key,
    $log: { debug() {} }
  }
  Object.assign(view, formatter.methods)
  Object.assign(view, formatter.data.call(view))
  return Object.fromEntries(
    formatter.computed.cleanedActions.call(view).map((action) => [action.name, action])
  )
}

test('a localized string can disables the row action and becomes its tooltip', () => {
  const actions = cleanedActions({
    canUpdate: '无权限',
    canDelete: false,
    canClone: '无权限'
  })
  assert.equal(actions.update.disabled, true)
  assert.equal(actions.update.tip, '无权限')
  assert.equal(actions.clone.disabled, true)
  assert.equal(actions.clone.tip, '无权限')
  assert.equal(actions.delete.disabled, true)
})

test('boolean can values keep their enabled state and tips', () => {
  const actions = cleanedActions({ canUpdate: true, canDelete: true, canClone: false })
  assert.equal(actions.update.disabled, false)
  assert.equal(actions.update.tip, undefined)
  assert.equal(actions.delete.disabled, false)
  assert.equal(actions.clone.disabled, true)
  assert.equal(actions.clone.title, 'Clone')
})

test('extra actions follow the same rule and keep their explicit tip', () => {
  const actions = cleanedActions({
    canUpdate: true,
    canDelete: true,
    canClone: true,
    extraActions: [
      { name: 'explained', title: 'Explained', can: 'NoPermission', tip: 'Custom reason' },
      { name: 'bare', title: 'Bare', can: 'NoPermission' }
    ]
  })
  assert.equal(actions.explained.disabled, true)
  assert.equal(actions.explained.tip, 'Custom reason')
  assert.equal(actions.bare.disabled, true)
  assert.equal(actions.bare.tip, 'NoPermission')
})
