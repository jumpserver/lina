import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import lodash from 'lodash'

const readSource = (path) => readFile(new URL('../src/' + path, import.meta.url), 'utf8')

async function component(path) {
  const source = await readSource(path)
  const script = parse(source)
    .descriptor.script.content.replace(/^import .*$/gm, '')
    .replace('export default', 'return')
  const deps = {
    _: lodash,
    cloneDeep: lodash.cloneDeep,
    Dialog: {},
    AutoDataForm: {},
    DataForm: {},
    FormGroupHeader: {}
  }
  return new Function(...Object.keys(deps), script)(...Object.values(deps))
}

const task = await component('components/Apps/AutomationParams/index.vue')
const platform = await component('views/assets/Platform/AutomationParamsSetting.vue')
const autoForm = await component('components/Form/AutoDataForm/index.vue')
const generatorSource = (await readSource('components/Form/AutoDataForm/utils.js'))
  .replace(/^import .*$/gm, '')
  .replace('export class FormFieldGenerator', 'return class FormFieldGenerator')
const Generator = new Function(
  '_',
  'assignIfNot',
  'toSentenceCase',
  'i18n',
  'console',
  generatorSource
)(lodash, lodash.defaults, (label) => label, { global: { t: (key) => key } }, { debug() {} })

const choices = [
  { value: 'keep', label: 'Keep current setting' },
  { value: 'policy', label: 'Use password policy' },
  { value: 'never', label: 'Never expire' }
]
const children = {
  groups: { type: 'string', label: 'Groups', default: 'Users' },
  password_expiration: { type: 'choice', label: 'Password expiration', choices, default: 'keep' }
}

function openDialog(dialog, method, value, pushAccountParams = {}) {
  const events = {}
  const vm = {
    ...dialog.methods,
    method,
    value,
    pushAccountParams,
    $emit: (name, payload) => (events[name] = payload),
    $t: (key) => key,
    $log: { debug() {} }
  }
  Object.assign(vm, dialog.data.call(vm))
  const meta = { type: 'nested object', style: { merge_platform_params: true }, children }
  vm.remoteMeta = { [method]: { ...meta, label: method } }
  if (dialog === task) {
    vm.remoteMeta.change_secret_local_windows = { ...meta, label: 'Local' }
    vm.setFormConfig(Object.keys(vm.remoteMeta))
    vm.onOpenDialog()
  } else {
    vm.onSetting()
  }
  const form = autoForm.computed.iForm.call(vm)
  const metadata = vm.config.remoteFieldsMeta || vm.remoteMeta
  autoForm.methods._cleanFormValue(form, metadata)
  const fields = vm.config.fieldsMeta[method].fieldsMeta
  const select = new Generator().generateField(
    'password_expiration',
    fields,
    metadata[method].children
  )
  return { vm, events, form, select }
}

for (const [name, dialog] of [
  ['task', task],
  ['platform', platform]
]) {
  test(name + ' renders choices and keeps nested defaults local until save', () => {
    const method = 'change_secret_ad_windows'
    const saved = { [method]: { groups: 'Operators' } }
    const { select, form, vm, events } = openDialog(dialog, method, saved)
    assert.equal(select.type, 'select')
    assert.equal(select.component || 'el-select', 'el-select')
    assert.equal(select.el.clearable, dialog === task)
    assert.deepEqual(select.options, choices)
    assert.equal(form[method].groups, 'Operators')
    assert.equal(form[method].password_expiration, dialog === task ? undefined : 'keep')
    assert.deepEqual(saved, { [method]: { groups: 'Operators' } })
    assert.deepEqual(events, {})
    form[method].password_expiration = 'policy'
    vm.onSubmit(form)
    assert.deepEqual(events.input[method], { groups: 'Operators', password_expiration: 'policy' })
    const reopened = openDialog(dialog, method, events.input)
    assert.equal(reopened.form[method].password_expiration, 'policy')
  })
}

test('changing only AD expiration does not override groups or other platforms', () => {
  const method = 'change_secret_ad_windows'
  const { form, events, vm, select } = openDialog(task, method, {})
  assert.equal(select.el.placeholder, 'InheritPlatformSettings')
  form[method].password_expiration = 'never'
  vm.onSubmit(form)
  assert.deepEqual(events.input, { [method]: { password_expiration: 'never' } })
  assert.equal(children.password_expiration.default, 'keep')
  assert.equal(children.groups.default, 'Users')
})

test('clearing task overrides restores platform inheritance without submitting blank fields', () => {
  const method = 'change_secret_ad_windows'
  for (const empty of [undefined, null, '']) {
    const saved = { [method]: { password_expiration: 'policy', groups: 'Operators' } }
    const { form, events, vm } = openDialog(task, method, saved)
    form[method].password_expiration = empty
    vm.onSubmit(form)
    assert.deepEqual(events.input, { [method]: { groups: 'Operators' } })
  }
})

test('automation methods without inheritance retain their own defaults', () => {
  const { vm } = openDialog(task, 'change_secret_ad_windows', {})
  vm.remoteMeta = { custom: { type: 'nested object', label: 'Custom', children } }
  vm.setFormConfig(['custom'])
  const form = {}
  autoForm.methods._cleanFormValue(form, vm.config.remoteFieldsMeta)
  assert.deepEqual(form.custom, { groups: 'Users', password_expiration: 'keep' })
})

test('single-account push uses platform values unless the account has its own params', () => {
  const method = 'push_account_local_windows'
  const defaults = { [method]: { groups: 'Operators', password_expiration: 'never' } }
  const { form, events, vm } = openDialog(platform, method, {}, defaults)
  assert.equal(form[method].password_expiration, 'never')
  form[method].password_expiration = 'keep'
  vm.onSubmit(form)
  assert.equal(defaults[method].password_expiration, 'never')
  assert.equal(events.submit[method].password_expiration, 'keep')
  assert.deepEqual(openDialog(platform, method, events.submit, defaults).form, events.submit)
})
