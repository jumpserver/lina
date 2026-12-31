import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import lodash from 'lodash'
import { computed, defineAsyncComponent, markRaw, reactive } from 'vue'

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
    GenericCreateUpdatePage: {},
    AutoDataForm: {},
    DataForm: {},
    FormGroupHeader: {}
  }
  return new Function(...Object.keys(deps), script)(...Object.values(deps))
}

const task = await component('components/Apps/AutomationParams/index.vue')
const platform = await component('views/assets/Platform/AutomationParamsSetting.vue')
const autoForm = await component('components/Form/AutoDataForm/index.vue')
const formItem = await component(
  'components/Form/DataForm/components/el-form-renderer/components/render-form-item.vue'
)
const generatorSource = (await readSource('components/Form/AutoDataForm/utils.js'))
  .replace(/^import .*$/gm, '')
  .replace('export class FormFieldGenerator', 'return class FormFieldGenerator')
const Generator = new Function(
  '_',
  'assignIfNot',
  'toSentenceCase',
  'i18n',
  'console',
  'defineAsyncComponent',
  'markRaw',
  'JsonEditorPlaceholder',
  generatorSource
)(
  lodash,
  lodash.defaults,
  (label) => label,
  { global: { t: (key) => key } },
  { debug() {} },
  defineAsyncComponent,
  markRaw,
  {}
)

const choices = [
  { value: 'keep', label: 'Keep current setting' },
  { value: 'policy', label: 'Use password policy' },
  { value: 'never', label: 'Never expire' }
]
const help = {
  keep: 'Keep existing accounts unchanged.',
  policy: 'Use the applicable password policy.',
  never: 'Disable password expiration.'
}
const children = {
  groups: { type: 'string', label: 'Groups', default: 'Users' },
  password_expiration: {
    type: 'choice',
    label: 'Password expiration',
    choices,
    default: 'keep',
    style: { choice_help_text: help }
  }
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
    vm.remoteMeta[method.replace('_ad_', '_local_')] = { ...meta, label: 'Local' }
    vm.setFormConfig(Object.keys(vm.remoteMeta))
    vm.onOpenDialog()
  } else {
    vm.onSetting()
  }
  const form = reactive(autoForm.computed.iForm.call(vm))
  const metadata = vm.config.remoteFieldsMeta || vm.remoteMeta
  autoForm.methods._cleanFormValue(form, metadata)
  const fields = vm.config.fieldsMeta[method].fieldsMeta
  const select = new Generator().generateField(
    'password_expiration',
    fields,
    metadata[method].children
  )
  const hint = computed(() =>
    formItem.computed.choiceHelpText.call({
      data: select,
      itemValue: form[method].password_expiration
    })
  )
  return { vm, events, form, select, hint }
}

for (const [name, dialog] of [
  ['task', task],
  ['platform', platform]
]) {
  test(name + ' shows the current choice help when opening and changing the selection', () => {
    const method = 'push_account_ad_windows'
    const { form, hint } = openDialog(dialog, method, {})
    assert.equal(hint.value, dialog === task ? 'InheritPlatformSettingsHelp' : help.keep)
    for (const value of ['policy', 'never', 'keep']) {
      form[method].password_expiration = value
      assert.equal(hint.value, help[value])
    }
  })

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
    assert.equal(reopened.hint.value, help.policy)
  })
}

test('editing an account template initializes the push filter with its saved platforms', async () => {
  const template = await component('views/accounts/AccountTemplate/AccountTemplateCreateUpdate.vue')
  const platforms = []
  const fieldsMeta = { push_params: { el: { platforms } } }
  const saved = [{ id: 53 }, { id: 54 }]
  template.methods.getObjectDone.call(
    { fieldsMeta },
    { platforms: saved, secret_type: { value: 'password' } }
  )
  assert.deepEqual(platforms, saved)
})

test('reselecting a platform restores its push overrides without changing the saved values', () => {
  const local = 'push_account_local_windows'
  const ad = 'push_account_ad_windows'
  const saved = {
    [local]: { password_expiration: 'never' },
    [ad]: { password_expiration: 'policy' }
  }
  const { vm, events } = openDialog(task, ad, saved)
  vm.setFormConfig([local])
  assert.deepEqual(vm.form, { [local]: saved[local] })
  vm.setFormConfig([local, ad])
  assert.deepEqual(vm.form, saved)
  assert.notEqual(vm.form[ad], saved[ad])
  vm.onSubmit(vm.form)
  assert.deepEqual(events.input, saved)
})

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
    const { form, events, vm, hint } = openDialog(task, method, saved)
    assert.equal(hint.value, help.policy)
    form[method].password_expiration = empty
    assert.equal(hint.value, 'InheritPlatformSettingsHelp')
    vm.onSubmit(form)
    assert.deepEqual(events.input, { [method]: { groups: 'Operators' } })
  }
})

test('other choices retain static help when their value has no dynamic text', () => {
  for (const choiceHelpText of [undefined, { fast: 'Run quickly.' }, { slow: {} }]) {
    const data = { choiceHelpText, helpText: 'Select a mode.' }
    assert.equal(formItem.computed.choiceHelpText.call({ data, itemValue: 'slow' }), '')
    assert.equal(formItem.computed.helpText.call({ data }), 'Select a mode.')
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
  const { form, events, vm, hint } = openDialog(platform, method, {}, defaults)
  assert.equal(hint.value, help.never)
  assert.equal(form[method].password_expiration, 'never')
  form[method].password_expiration = 'keep'
  vm.onSubmit(form)
  assert.equal(defaults[method].password_expiration, 'never')
  assert.equal(events.submit[method].password_expiration, 'keep')
  assert.deepEqual(openDialog(platform, method, events.submit, defaults).form, events.submit)
})
