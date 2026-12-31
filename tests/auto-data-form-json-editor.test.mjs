import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { compile } from '@vue/compiler-dom'
import { parse } from '@vue/compiler-sfc'
import lodash from 'lodash'
import * as Vue from 'vue'
import transformContent from '../src/components/Form/DataForm/components/el-form-renderer/util/transform-content.js'

const srcDir = new URL('../src/', import.meta.url)

function readSource(relativePath) {
  return readFile(new URL(relativePath, srcDir), 'utf8')
}

function stripImports(source) {
  return source
    .replace(/^import[\s\S]*?from ['"][^'"]+['"]\s*$/gm, '')
    .replace(/^import\s+['"][^'"]+['"]\s*$/gm, '')
}

async function loadFormFieldGenerator(defineAsyncComponentImpl = Vue.defineAsyncComponent) {
  const source = await readSource('components/Form/AutoDataForm/utils.js')
  const body = stripImports(source).replace(
    'export class FormFieldGenerator',
    'return class FormFieldGenerator'
  )
  const rules = {
    Required: { required: true, trigger: 'blur' },
    RequiredChange: { required: true, trigger: 'change' }
  }
  const Generator = new Function(
    'defineAsyncComponent',
    'markRaw',
    'ObjectSelect2',
    'NestedField',
    'rules',
    'BasicTree',
    'JsonEditorPlaceholder',
    'assignIfNot',
    'toSentenceCase',
    'TagInput',
    'i18n',
    '_',
    'console',
    body
  )(
    defineAsyncComponentImpl,
    Vue.markRaw,
    { name: 'ObjectSelect2' },
    { name: 'NestedField' },
    rules,
    { name: 'BasicTree' },
    { name: 'JsonEditorPlaceholder' },
    lodash.defaults,
    (label) => label,
    { name: 'TagInput' },
    { global: { t: (key) => key } },
    lodash,
    { debug() {} }
  )
  return { Generator, rules, source }
}

async function loadDataFormComputed() {
  const source = await readSource('components/Form/DataForm/index.vue')
  const { descriptor } = parse(source)
  const component = new Function(
    'randomString',
    'markRaw',
    'toRaw',
    'ElFormRender',
    'FormActionButton',
    'runWithoutUniqueCheck',
    stripImports(descriptor.script.content).replace('export default', 'return')
  )(
    () => 'form-id',
    Vue.markRaw,
    Vue.toRaw,
    {},
    {},
    (fn) => fn()
  )
  return component.computed
}

async function loadRenderFormItem() {
  const source = await readSource(
    'components/Form/DataForm/components/el-form-renderer/components/render-form-item.vue'
  )
  const { descriptor } = parse(source)
  const script = new Function(
    '_frompairs',
    '_get',
    '_includes',
    '_topairs',
    'markRaw',
    'toRaw',
    'inject',
    'FORM_RENDERER_KEY',
    'getEnableWhenStatus',
    'noop',
    stripImports(descriptor.script.content).replace('export default', 'return')
  )(
    (entries) => Object.fromEntries(entries),
    lodash.get,
    lodash.includes,
    (obj) => Object.entries(obj || {}),
    Vue.markRaw,
    Vue.toRaw,
    Vue.inject,
    'form-renderer',
    () => true,
    () => {}
  )
  const render = new Function(
    'Vue',
    compile(descriptor.template.content, { mode: 'function', prefixIdentifiers: true }).code
  )(Vue)
  return { ...script, render }
}

function createNoopRenderer() {
  const createNode = (extra) => ({ ...extra, parent: null, children: [] })
  return Vue.createRenderer({
    patchProp() {},
    insert(child, parent, anchor = null) {
      if (!parent) return
      if (child.parent) {
        const idx = child.parent.children.indexOf(child)
        if (idx > -1) child.parent.children.splice(idx, 1)
      }
      child.parent = parent
      const anchorIdx = anchor ? parent.children.indexOf(anchor) : -1
      if (anchorIdx > -1) parent.children.splice(anchorIdx, 0, child)
      else parent.children.push(child)
    },
    remove(child) {
      if (!child.parent) return
      const idx = child.parent.children.indexOf(child)
      if (idx > -1) child.parent.children.splice(idx, 1)
      child.parent = null
    },
    createElement: (tag) => createNode({ tag, style: {} }),
    createText: (text) => createNode({ text }),
    createComment: (text) => createNode({ comment: text }),
    setText(node, text) {
      node.text = text
    },
    setElementText(node, text) {
      node.text = text
    },
    parentNode: (node) => node?.parent || null,
    nextSibling(node) {
      const siblings = node?.parent?.children
      if (!siblings) return null
      const idx = siblings.indexOf(node)
      return idx > -1 ? siblings[idx + 1] || null : null
    }
  })
}

async function flushAsync() {
  await new Promise((resolve) => setTimeout(resolve, 0))
  await Vue.nextTick()
}

test('FormFieldGenerator generates json fields with a shared raw async JsonEditor component', async () => {
  const registeredOptions = []
  const trackedDefineAsyncComponent = (options) => {
    registeredOptions.push(options)
    return Vue.defineAsyncComponent(options)
  }

  const { Generator, rules, source } = await loadFormFieldGenerator(trackedDefineAsyncComponent)

  assert.doesNotMatch(
    source,
    /^import\s+JsonEditor\s+from\s+['"]@\/components\/Form\/FormFields\/JsonEditor\.vue['"]/m
  )
  assert.equal(registeredOptions.length, 1, 'module must register a single shared async component')
  assert.equal(registeredOptions[0].delay, 0)
  assert.equal(registeredOptions[0].loadingComponent?.name, 'JsonEditorPlaceholder')
  assert.match(
    registeredOptions[0].loader.toString(),
    /import\(['"]@\/components\/Form\/FormFields\/JsonEditor\.vue['"]\)/
  )

  const originalDocument = globalThis.document
  globalThis.document = { cookie: '' }
  try {
    const generatorA = new Generator()
    const generatorB = new Generator()
    const remoteMeta = {
      extra: { type: 'json', label: 'Extra', required: true },
      metadata: { type: 'json', label: 'Metadata' },
      name: { type: 'string', label: 'Name', max_length: 64 }
    }

    const extraField = generatorA.generateField('extra', {}, remoteMeta)
    const metadataField = generatorB.generateField('metadata', {}, remoteMeta)
    const nameField = generatorA.generateField('name', {}, remoteMeta)

    assert.equal(extraField.type, 'json-editor')
    assert.equal(metadataField.type, 'json-editor')
    assert.equal(extraField.component, metadataField.component)
    assert.equal(extraField.component.name, 'AsyncComponentWrapper')
    assert.equal(typeof extraField.component.__asyncLoader, 'function')
    assert.equal(extraField.component.__asyncResolved, undefined)
    assert.equal(Vue.reactive({ comp: extraField.component }).comp, extraField.component)
    assert.deepEqual(extraField.rules, [rules.RequiredChange])
    assert.equal(nameField.component, undefined)

    const CustomEditor = { name: 'CustomJsonEditor' }
    const overridden = generatorA.generateField(
      'extra',
      { extra: { component: CustomEditor } },
      remoteMeta
    )
    assert.equal(overridden.component, CustomEditor)
  } finally {
    globalThis.document = originalDocument
  }
})

test('DataForm processedFields and el-form-renderer transformContent preserve raw async component', async () => {
  const { Generator } = await loadFormFieldGenerator()
  const computed = await loadDataFormComputed()
  const originalDocument = globalThis.document
  globalThis.document = { cookie: '' }
  try {
    const generated = new Generator().generateFields(
      ['extra'],
      {},
      { extra: { type: 'json', label: 'Extra', required: true } }
    )
    const processed = computed.processedFields.call({ fields: generated })
    const transformed = transformContent(processed)

    assert.equal(processed[0].component, generated[0].component)
    assert.equal(transformed[0].component, generated[0].component)
    assert.equal(typeof transformed[0].component.__asyncLoader, 'function')
    assert.equal(Vue.reactive({ comp: transformed[0].component }).comp, generated[0].component)
    assert.equal(transformed[0].type, 'json-editor')
    assert.equal(transformed[0].rules.length, 1)
  } finally {
    globalThis.document = originalDocument
  }
})

test('render-form-item supports async JsonEditor two-way binding, validation, and server error backfill', async (t) => {
  const RenderFormItem = await loadRenderFormItem()
  const renderer = createNoopRenderer()

  let resolveEditor
  const loaderPromise = new Promise((resolve) => {
    resolveEditor = resolve
  })

  const mountedEditorProps = []
  let editorEmit = null
  const MockJsonEditor = Vue.defineComponent({
    name: 'JsonEditor',
    props: {
      value: {
        type: [String, Object, Array, Number, Boolean],
        default: () => ({})
      },
      modelValue: {
        type: [String, Object, Array, Number, Boolean],
        default: undefined
      },
      disabled: Boolean,
      rawText: Boolean
    },
    emits: ['change', 'input', 'update:modelValue'],
    setup(props, { emit, expose }) {
      editorEmit = emit
      mountedEditorProps.push(props)
      expose({
        parseEditorValue: () => ({ parsedFromRef: true, value: props.value })
      })
      return () => Vue.h('div', { class: 'mock-json-editor' })
    }
  })

  const AsyncEditor = Vue.markRaw(Vue.defineAsyncComponent(() => loaderPromise))

  const formItemAttrsLog = []
  const validateCalls = []
  const FormItemStub = Vue.defineComponent({
    name: 'ElFormItem',
    inheritAttrs: false,
    setup(_, { attrs, slots, expose }) {
      expose({
        validate(trigger, cb) {
          validateCalls.push(trigger)
          cb?.(true)
        }
      })
      return () => {
        formItemAttrsLog.push({ error: attrs.error, prop: attrs.prop, rules: attrs.rules })
        return Vue.h('div', { class: 'el-form-item-stub' }, [slots.default?.()])
      }
    }
  })

  const itemValue = Vue.ref({ initial: true })
  const serverErrors = Vue.ref({ extra: 'Invalid JSON from server' })
  const updateEvents = []
  const fieldData = transformContent([
    {
      id: 'extra',
      prop: 'extra',
      type: 'json-editor',
      label: 'Extra',
      component: AsyncEditor,
      el: { rawText: false },
      attrs: { error: '' },
      rules: [{ required: true, trigger: 'change' }]
    }
  ])[0]

  const app = renderer.createApp({
    setup() {
      Vue.provide('form-renderer', {
        updateForm: () => {},
        setOptions: () => {},
        getElForm: () => ({ getField: () => null, validateField: () => {} }),
        getFormValue: () => ({ extra: itemValue.value })
      })
      return () =>
        Vue.h(RenderFormItem, {
          data: fieldData,
          itemValue: itemValue.value,
          value: { extra: itemValue.value },
          serverErrors: serverErrors.value,
          onUpdateValue: (payload) => {
            updateEvents.push(payload)
            itemValue.value = payload.value
          }
        })
    }
  })
  app.component('el-form-item', FormItemStub)
  for (const name of [
    'el-option',
    'el-checkbox-button',
    'el-checkbox',
    'el-radio',
    'el-tooltip',
    'el-icon',
    'Warning',
    'el-alert'
  ]) {
    app.component(name, { render: () => null })
  }
  app.directive('sanitize', {})
  app.mount({ tag: 'root', children: [] })
  t.after(() => app.unmount())
  await Vue.nextTick()

  // Server errors and validation metadata are wired to el-form-item even before the async chunk resolves.
  assert.equal(formItemAttrsLog.at(-1).error, 'Invalid JSON from server')
  assert.equal(formItemAttrsLog.at(-1).prop, 'extra')
  assert.equal(formItemAttrsLog.at(-1).rules.length, 1)
  assert.equal(mountedEditorProps.length, 0)

  // Value changes arriving while the chunk is still loading must be delivered once mounted.
  itemValue.value = { queuedBeforeResolve: 1 }
  await Vue.nextTick()

  resolveEditor(MockJsonEditor)
  await flushAsync()

  assert.equal(mountedEditorProps.length, 1)
  assert.deepEqual(mountedEditorProps[0].value, { queuedBeforeResolve: 1 })
  assert.deepEqual(mountedEditorProps[0].modelValue, { queuedBeforeResolve: 1 })

  // Verify change, input, and update:modelValue emissions all update the form model and trigger validation.
  editorEmit('change', { updatedViaChange: true })
  await Vue.nextTick()
  assert.deepEqual(itemValue.value, { updatedViaChange: true })
  assert.deepEqual(mountedEditorProps[0].value, { updatedViaChange: true })
  assert.deepEqual(mountedEditorProps[0].modelValue, { updatedViaChange: true })
  assert.equal(validateCalls.length, 1)
  assert.equal(validateCalls[0], 'change')

  editorEmit('input', '{"draft":1}')
  await Vue.nextTick()
  assert.equal(itemValue.value, '{"draft":1}')
  assert.equal(mountedEditorProps[0].value, '{"draft":1}')
  assert.equal(validateCalls.length, 2)

  editorEmit('update:modelValue', { updatedViaVModel: true })
  await Vue.nextTick()
  assert.deepEqual(itemValue.value, { updatedViaVModel: true })
  assert.deepEqual(mountedEditorProps[0].value, { updatedViaVModel: true })
  assert.equal(validateCalls.length, 3)

  // Clearing server errors updates el-form-item immediately.
  serverErrors.value = { extra: '' }
  await Vue.nextTick()
  assert.equal(formItemAttrsLog.at(-1).error, '')
  assert.equal(updateEvents.length, 3)
})

test('async JsonEditor renders zero-delay placeholder with safe parseEditorValue before resolving', async (t) => {
  const placeholderSource = await readSource('components/Form/FormFields/JsonEditorPlaceholder.vue')
  const { descriptor } = parse(placeholderSource)
  const PlaceholderComp = {
    ...new Function(stripImports(descriptor.script.content).replace('export default', 'return'))(),
    render: new Function(
      'Vue',
      compile(descriptor.template.content, { mode: 'function', prefixIdentifiers: true }).code
    )(Vue)
  }

  const renderer = createNoopRenderer()
  let resolveEditor
  const loaderPromise = new Promise((resolve) => {
    resolveEditor = resolve
  })
  const MockJsonEditor = Vue.defineComponent({
    name: 'JsonEditor',
    props: { value: { type: Object, default: () => ({}) } },
    setup(props, { expose }) {
      expose({ parseEditorValue: () => ({ ...props.value, parsed: true }) })
      return () => Vue.h('div')
    }
  })
  const AsyncEditor = Vue.markRaw(
    Vue.defineAsyncComponent({
      loader: () => loaderPromise,
      loadingComponent: PlaceholderComp,
      delay: 0
    })
  )
  const editorRef = Vue.ref()
  const app = renderer.createApp({
    render: () => Vue.h(AsyncEditor, { ref: editorRef, value: { ok: 1 } })
  })
  app.mount({ tag: 'root', children: [] })
  t.after(() => app.unmount())
  await Vue.nextTick()

  // Before the async chunk resolves, placeholder preserves ref.parseEditorValue() safely.
  assert.deepEqual(editorRef.value.parseEditorValue(), { ok: 1 })

  resolveEditor(MockJsonEditor)
  await flushAsync()

  assert.deepEqual(editorRef.value.parseEditorValue(), { ok: 1, parsed: true })
})

test('FormFields barrel and ProtocolSettingDialog lazy-load JsonEditor without static imports', async () => {
  const formFieldsIndex = await readSource('components/Form/FormFields/index.js')
  assert.doesNotMatch(formFieldsIndex, /^import\s+JsonEditor\s+from\s+['"]\.\/JsonEditor\.vue['"]/m)
  assert.match(formFieldsIndex, /loader:\s*\(\)\s*=>\s*import\(['"]\.\/JsonEditor\.vue['"]\)/)
  assert.match(formFieldsIndex, /loadingComponent:\s*JsonEditorPlaceholder/)
  assert.match(formFieldsIndex, /export default \{[\s\S]*\bJsonEditor\b[\s\S]*\}/)
  assert.match(formFieldsIndex, /export \{[\s\S]*\bJsonEditor\b[\s\S]*\}/)

  const protocolDialog = await readSource(
    'components/Form/FormFields/ProtocolSelector/ProtocolSettingDialog.vue'
  )
  assert.doesNotMatch(
    protocolDialog,
    /^import\s+JsonEditor\s+from\s+['"]@\/components\/Form\/FormFields\/JsonEditor\.vue['"]/m
  )
  assert.match(
    protocolDialog,
    /loader:\s*\(\)\s*=>\s*import\(['"]@\/components\/Form\/FormFields\/JsonEditor\.vue['"]\)/
  )
  assert.match(protocolDialog, /loadingComponent:\s*JsonEditorPlaceholder/)
})

test('FormFields barrel lazy-loads UserPassword and PasswordInput while keeping synchronous password rules', async () => {
  const formFieldsIndex = await readSource('components/Form/FormFields/index.js')
  assert.doesNotMatch(
    formFieldsIndex,
    /^import\s+UserPassword\s+from\s+['"]\.\/UserPassword\.vue['"]/m
  )
  assert.doesNotMatch(
    formFieldsIndex,
    /^import\s+PasswordInput\s+from\s+['"]\.\/PasswordInput\.vue['"]/m
  )
  assert.match(
    formFieldsIndex,
    /const UserPassword = markRaw\(\s*defineAsyncComponent\(\{[\s\S]*?import\(['"]\.\/UserPassword\.vue['"]\)[\s\S]*?loadingComponent:\s*PasswordInputPlaceholder[\s\S]*?delay:\s*0/
  )
  assert.match(formFieldsIndex, /UserPassword\.rules = userPasswordRules/)

  const rulesSource = await readSource('components/Form/FormFields/userPasswordRules.js')
  const storeStub = {
    getters: {
      currentUserIsAdmin: false,
      publicSettings: {
        PASSWORD_RULE: {
          SECURITY_PASSWORD_UPPER_CASE: true,
          SECURITY_PASSWORD_LOWER_CASE: true,
          SECURITY_PASSWORD_NUMBER: true,
          SECURITY_PASSWORD_SPECIAL_CHAR: true,
          SECURITY_PASSWORD_MIN_LENGTH: 8,
          SECURITY_ADMIN_USER_PASSWORD_MIN_LENGTH: 12
        }
      }
    }
  }
  const { userPasswordRules } = new Function(
    'store',
    'i18n',
    stripImports(rulesSource).replace(
      'export function userPasswordRules',
      'function userPasswordRules'
    ) + '\nreturn { userPasswordRules }'
  )(storeStub, { t: (key, args) => (args ? `${key}:${args.join(',')}` : key) })

  const AsyncUserPassword = Vue.markRaw(
    Vue.defineAsyncComponent(() => Promise.resolve({ name: 'UserPassword' }))
  )
  AsyncUserPassword.rules = userPasswordRules

  const [adminField] = transformContent([
    {
      id: 'password',
      prop: 'password',
      component: AsyncUserPassword,
      el: { userIsOrgAdmin: true }
    }
  ])

  assert.equal(adminField.component, AsyncUserPassword)
  assert.equal(adminField.rules.length, 1)

  const validate = (value) =>
    new Promise((resolve) =>
      adminField.rules[0].validator({}, value, (err) => resolve(err || null))
    )

  assert.equal(await validate(''), null)
  assert.equal((await validate('lowercase1!')).message, 'UPPER_CASE_REQUIRED')
  assert.equal((await validate('Abcdef1!')).message, 'MIN_LENGTH_ERROR:12')
  assert.equal(await validate('Abcdefgh123!'), null)
})

test('PasswordInput lazy-loads strength meter on focus/input with zero-delay placeholder and syncs initial value', async (t) => {
  const passwordInputSource = await readSource('components/Form/FormFields/PasswordInput.vue')
  assert.doesNotMatch(passwordInputSource, /from\s+['"]vue-password-strength-meter['"]/)
  assert.doesNotMatch(
    passwordInputSource,
    /import\s+['"]vue-password-strength-meter\/style\.css['"]/
  )
  assert.match(
    passwordInputSource,
    /const loadPasswordStrengthMeter = \(\)\s*=>\s*import\(['"]\.\/passwordStrengthMeter['"]\)/
  )
  assert.match(passwordInputSource, /loadingComponent:\s*PasswordStrengthMeterPlaceholder/)
  assert.match(passwordInputSource, /delay:\s*0/)

  const wrapperSource = await readSource('components/Form/FormFields/passwordStrengthMeter.js')
  let loadCount = 0
  let resolveMeter
  const meterPromise = new Promise((resolve) => {
    resolveMeter = resolve
  })

  const observedScores = []
  const FakeBaseMeter = {
    name: 'VuePasswordStrengthMeter',
    props: { modelValue: { type: String, default: '' } },
    emits: ['update:modelValue', 'score', 'feedback'],
    data() {
      return { password: null }
    },
    computed: {
      passwordStrength() {
        return this.password ? Math.min(4, this.password.length) : null
      }
    },
    watch: {
      modelValue(val) {
        this.password = val
      },
      passwordStrength(score) {
        this.$emit('score', score)
      }
    },
    render() {
      observedScores.push(this.passwordStrength)
      return Vue.h('div', { class: 'meter', 'data-score': this.passwordStrength })
    }
  }

  const WrappedMeter = new Function(
    'PasswordStrengthMeter',
    stripImports(wrapperSource).replace('export default', 'return')
  )(FakeBaseMeter)

  const { descriptor } = parse(passwordInputSource)
  const PasswordInputComp = {
    ...new Function(
      'defineAsyncComponent',
      'h',
      'markRaw',
      'loadCount',
      'meterPromise',
      stripImports(descriptor.script.content)
        .replace(
          /^const loadPasswordStrengthMeter = .*$/m,
          'const loadPasswordStrengthMeter = () => { loadCount(); return meterPromise }'
        )
        .replace('export default', 'return')
    )(Vue.defineAsyncComponent, Vue.h, Vue.markRaw, () => loadCount++, meterPromise),
    render: new Function(
      'Vue',
      compile(descriptor.template.content, { mode: 'function', prefixIdentifiers: true }).code
    )(Vue)
  }

  const originalWindow = globalThis.window
  globalThis.window = { setInterval: () => 1, clearInterval: () => {} }
  const renderer = createNoopRenderer()
  const value = Vue.ref('')
  const emittedScores = []
  let inputVm = null
  const app = renderer.createApp({
    render: () =>
      Vue.h(PasswordInputComp, {
        ref: (el) => {
          inputVm = el
        },
        value: value.value,
        attrs: { showStrengthMeter: true },
        onScore: (score) => emittedScores.push(score)
      })
  })
  app.component('el-input', { render: () => Vue.h('input') })
  app.mount({ tag: 'root', children: [] })
  t.after(() => {
    app.unmount()
    globalThis.window = originalWindow
  })
  await Vue.nextTick()

  // Before focus or input, the strength meter chunk must not be requested.
  assert.equal(loadCount, 0)

  // Focusing the input warms up the strength meter chunk ahead of typing.
  inputVm.startNativeValueObserver()
  assert.equal(loadCount, 1)

  // Typing mounts the async strength meter (with placeholder while pending) and syncs score on resolve.
  value.value = 'Secr'
  await Vue.nextTick()

  resolveMeter(WrappedMeter)
  await flushAsync()

  assert.equal(observedScores.at(-1), 4)
  assert.deepEqual(emittedScores, [4])
})
