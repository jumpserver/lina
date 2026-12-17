import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'

function stripImportsAndReturnDefault(script) {
  return script
    .replace(/^import[\s\S]*?from ['"][^'"]+['"]\s*$/gm, '')
    .replace('export default', 'return')
}

async function loadSfcScript(relativePath, argNames, argValues) {
  const source = await readFile(new URL(relativePath, import.meta.url), 'utf8')
  const { descriptor } = parse(source)
  return new Function(...argNames, stripImportsAndReturnDefault(descriptor.script.content))(
    ...argValues
  )
}

const RenderFormItem = await loadSfcScript(
  '../src/components/Form/DataForm/components/el-form-renderer/components/render-form-item.vue',
  [
    '_frompairs',
    '_get',
    '_includes',
    '_topairs',
    'markRaw',
    'toRaw',
    'inject',
    'FORM_RENDERER_KEY',
    'getEnableWhenStatus',
    'noop'
  ],
  [
    (entries) => Object.fromEntries(entries),
    () => undefined,
    () => false,
    (obj) => Object.entries(obj || {}),
    (value) => value,
    (value) => value,
    () => ({}),
    'form-renderer',
    () => true,
    () => {}
  ]
)

const SettingsFormRenderer = await loadSfcScript(
  '../src/components/Settings/SettingsFormRenderer.vue',
  [
    'ElFormRenderer',
    'getEnableWhenStatus',
    'SettingsCard',
    'SettingsDisclosure',
    'SettingsFieldDirtyIndicator',
    'SettingsFieldHelp',
    'SettingsFormCard',
    'SettingsFormSection',
    'SettingsStatusIcon',
    'observeCardColumnLayout',
    'PAGE_SIDEBAR_FIT'
  ],
  [
    { components: { RenderFormItem }, setup: () => ({}) },
    () => true,
    {},
    {},
    {},
    {},
    {},
    {},
    {},
    () => null,
    'page-sidebar-fit'
  ]
)

const SettingsFormItem = SettingsFormRenderer.components.RenderFormItem

let mockedFormItem = null
const JsonEditor = await loadSfcScript(
  '../src/components/Form/FormFields/JsonEditor.vue',
  [
    'Codemirror',
    'useFormItem',
    'foldMarkers',
    'basicSetup',
    'EditorView',
    'StreamLanguage',
    'json',
    'markRaw',
    '_isEqual',
    'observeGutterWidth'
  ],
  [
    {},
    () => ({ formItem: mockedFormItem }),
    {},
    {},
    { lineWrapping: {} },
    { define: () => ({}) },
    {},
    (value) => value,
    (a, b) => JSON.stringify(a) === JSON.stringify(b),
    () => ({ disconnect() {} })
  ]
)

function filterRulesForTrigger(rules, trigger) {
  return (Array.isArray(rules) ? rules : []).filter((rule) => {
    if (!rule.trigger || !trigger) return true
    return Array.isArray(rule.trigger) ? rule.trigger.includes(trigger) : rule.trigger === trigger
  })
}

function createField(
  rules,
  {
    component = RenderFormItem,
    id = 'web_idle_lock_time',
    prop = '',
    dataExtra = {},
    withFormItem = true,
    viaGetField = false
  } = {}
) {
  const formItemValidations = []
  const fallbackValidations = []
  const clearedFields = []
  const emitted = []

  const formItem = {
    validate(trigger, callback) {
      formItemValidations.push({
        trigger,
        matchedRules: filterRulesForTrigger(vm.data.rules, trigger),
        hasCallback: typeof callback === 'function'
      })
      callback?.(true)
    }
  }

  const elForm = {
    getField(targetProp) {
      return withFormItem && viaGetField && targetProp === vm.itemProp ? formItem : undefined
    },
    validateField(targetProp, callback) {
      fallbackValidations.push({
        prop: targetProp,
        hasCallback: typeof callback === 'function'
      })
      callback?.(true)
    },
    clearValidate(targetProp) {
      clearedFields.push(targetProp)
    }
  }

  const vm = {
    ...component.data.call({ data: { id, rules, ...dataExtra } }),
    ...component.methods,
    data: { id, rules, ...dataExtra },
    prop,
    $refs: withFormItem && !viaGetField ? { formItem } : {},
    formRendererContext: { getElForm: () => elForm, updateForm: null },
    $nextTick: (callback) => callback(),
    $emit: (...args) => emitted.push(args)
  }

  for (const [name, getter] of Object.entries(component.computed || {})) {
    Object.defineProperty(vm, name, {
      get: () => getter.call(vm),
      enumerable: true,
      configurable: true
    })
  }

  return { vm, formItemValidations, fallbackValidations, clearedFields, emitted }
}

test('blur-only rules (string or array) never trigger validation on input or change', () => {
  const blurOnlyRules = [
    { label: 'required: false + blur', rule: { required: false, trigger: 'blur' } },
    { label: 'required: true + blur', rule: { required: true, trigger: 'blur' } },
    { label: 'validator + blur', rule: { validator: () => {}, trigger: 'blur' } },
    { label: 'pattern + blur', rule: { pattern: /^\d+$/, trigger: 'blur' } },
    { label: 'max + blur', rule: { max: 15, trigger: 'blur' } },
    { label: 'UniqueCheck array ["blur"]', rule: { validator: () => {}, trigger: ['blur'] } }
  ]

  for (const { label, rule } of blurOnlyRules) {
    const { vm, formItemValidations, fallbackValidations } = createField([rule])
    assert.equal(vm.hasChangeTrigger, false, `${label} should not trigger on change`)

    vm.handleValueUpdate({
      id: 'web_idle_lock_time',
      value: '0',
      atChange: () => {},
      originInput: () => {},
      updateForm: null
    })
    vm.listeners.change('0')

    assert.deepEqual(formItemValidations, [], `${label} must not validate on input/change`)
    assert.deepEqual(fallbackValidations, [], `${label} must not fall back to validateField`)
  }
})

test('submit-only rules never trigger validation on input or change', () => {
  for (const trigger of ['submit', ['submit']]) {
    const { vm, formItemValidations, fallbackValidations } = createField([
      { validator: () => {}, trigger }
    ])
    assert.equal(vm.hasChangeTrigger, false)
    vm.triggerValidate('mapping')
    assert.deepEqual(formItemValidations, [])
    assert.deepEqual(fallbackValidations, [])
  }
})

test('change, blur+change, and untriggered rules validate using only the change trigger', () => {
  const changeCases = [
    { id: 'alternate_account_id', rules: [{ required: true, trigger: 'change' }] },
    {
      id: 'apply_expire_soon_notice_minutes',
      rules: [{ validator: () => {}, trigger: ['blur', 'change'] }]
    },
    { id: 'name', rules: [{ required: true }] }
  ]

  for (const { id, rules } of changeCases) {
    const { vm, formItemValidations, fallbackValidations } = createField(rules, { id })
    assert.equal(vm.hasChangeTrigger, true)
    vm.triggerValidate(id)
    assert.equal(formItemValidations.length, 1)
    assert.equal(formItemValidations[0].trigger, 'change')
    assert.equal(formItemValidations[0].hasCallback, true)
    assert.equal(formItemValidations[0].matchedRules.length, 1)
    assert.deepEqual(fallbackValidations, [])
  }
})

test('mixed change and blur rules validate only change-triggered rules without running blur rules', () => {
  const emailRule = { type: 'email', trigger: ['blur', 'change'] }
  const maxRule = { max: 128, trigger: 'blur' }
  const uniqueRule = { validator: () => {}, trigger: ['blur'] }

  const { vm, formItemValidations, fallbackValidations } = createField(
    [emailRule, maxRule, uniqueRule],
    { id: 'EMAIL_FROM', viaGetField: true }
  )
  assert.equal(vm.hasChangeTrigger, true)

  vm.listeners.change('not-an-email')
  assert.equal(formItemValidations.length, 1)
  assert.equal(formItemValidations[0].trigger, 'change')
  assert.deepEqual(formItemValidations[0].matchedRules, [emailRule])
  assert.deepEqual(fallbackValidations, [])
})

test('hasChangeTrigger reacts to dynamic rules updates and guards non-array rules', () => {
  const { vm, formItemValidations } = createField(undefined)
  assert.equal(vm.hasChangeTrigger, false)
  vm.triggerValidate('web_idle_lock_time')
  assert.deepEqual(formItemValidations, [])

  vm.data.rules = { required: true, trigger: 'blur' }
  assert.equal(vm.hasChangeTrigger, false)

  vm.data.rules = [{ required: false, trigger: 'blur' }]
  assert.equal(vm.hasChangeTrigger, false)
  vm.triggerValidate('web_idle_lock_time')
  assert.deepEqual(formItemValidations, [])

  vm.data.rules = [{ required: true, trigger: 'change' }]
  assert.equal(vm.hasChangeTrigger, true)
  vm.triggerValidate('web_idle_lock_time')
  assert.equal(formItemValidations.length, 1)
  assert.equal(formItemValidations[0].trigger, 'change')
})

test('nested group fields validate using itemProp when falling back to elForm.validateField', () => {
  const { vm, fallbackValidations } = createField([{ required: true, trigger: 'change' }], {
    id: 'timeout',
    prop: 'security.timeout',
    withFormItem: false
  })
  vm.triggerValidate('timeout')
  assert.deepEqual(fallbackValidations, [{ prop: 'security.timeout', hasCallback: true }])
})

test('SettingsFormItem respects validateOnChange=false and shares trigger-aware validation', () => {
  const blurField = createField([{ required: false, trigger: 'blur' }], {
    component: SettingsFormItem,
    id: 'web_idle_lock_time'
  })
  blurField.vm.triggerValidate('web_idle_lock_time')
  assert.deepEqual(blurField.formItemValidations, [])
  assert.deepEqual(blurField.clearedFields, [])

  const changeField = createField([{ validator: () => {}, trigger: ['blur', 'change'] }], {
    component: SettingsFormItem,
    id: 'EMAIL_FROM'
  })
  changeField.vm.triggerValidate('EMAIL_FROM')
  assert.equal(changeField.formItemValidations.length, 1)
  assert.equal(changeField.formItemValidations[0].trigger, 'change')

  const asyncField = createField([{ validator: () => {}, trigger: 'submit' }], {
    component: SettingsFormItem,
    id: 'EMAIL_CACERT_CONTENT',
    dataExtra: { validateOnChange: false }
  })
  asyncField.vm.triggerValidate('EMAIL_CACERT_CONTENT')
  assert.deepEqual(asyncField.formItemValidations, [])
  assert.deepEqual(asyncField.clearedFields, ['EMAIL_CACERT_CONTENT'])
})

test('JsonEditor validates blur rules when rawText is enabled', () => {
  const blurCalls = []
  mockedFormItem = {
    validate(trigger, callback) {
      blurCalls.push({ trigger, hasCallback: typeof callback === 'function' })
      callback?.(true)
    }
  }
  const setupState = JsonEditor.setup()
  const rawEditor = {
    ...setupState,
    ...JsonEditor.methods,
    rawText: true,
    editorValue: '{bad json',
    $nextTick: (callback) => callback(),
    $emit: () => {},
    $message: { error: () => {} },
    $tc: (key) => key
  }
  rawEditor.handleBlur()
  assert.deepEqual(blurCalls, [{ trigger: 'blur', hasCallback: true }])

  const emitted = []
  const parsedEditor = {
    ...setupState,
    ...JsonEditor.methods,
    rawText: false,
    editorValue: '{"key": "value"}',
    $nextTick: (callback) => callback(),
    $emit: (...args) => emitted.push(args),
    $message: { error: () => {} },
    $tc: (key) => key
  }
  parsedEditor.handleBlur()
  assert.deepEqual(emitted, [['change', { key: 'value' }]])
  assert.equal(blurCalls.length, 1)
})
