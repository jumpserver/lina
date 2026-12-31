import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import { compile } from '@vue/compiler-dom'
import { renderToString } from '@vue/server-renderer'
import { ElButton } from 'element-plus'
import * as Vue from 'vue'

const source = await readFile(
  new URL('../src/components/Form/DataForm/index.vue', import.meta.url),
  'utf8'
)
const { descriptor } = parse(source)
// oxlint-disable-next-line no-new-func
const component = new Function(
  'randomString',
  'markRaw',
  'toRaw',
  'ElFormRender',
  'FormActionButton',
  'runWithoutUniqueCheck',
  descriptor.script.content.replace(/^import .*$/gm, '').replace('export default', 'return')
)(
  () => 'test-form-id',
  (value) => value,
  (value) => value,
  {
    inheritAttrs: false,
    render() {
      return [this.$slots['form-actions']?.({ group: { id: 'ldap' } }), this.$slots.default?.()]
    }
  },
  { name: 'FormActionButton', render: () => null },
  (fn) => fn()
)

function createForm() {
  const validates = []
  const emitted = []
  const form = {
    validate() {
      return new Promise((resolve, reject) => validates.push({ resolve, reject }))
    },
    getFormValue() {
      return { name: 'duplicate-check' }
    }
  }
  const vm = {
    ...component.data.call({ submitBtnText: '' }),
    ...component.methods,
    $refs: { form },
    $emit(...args) {
      emitted.push(args)
    }
  }
  return { vm, form, validates, emitted }
}

function countEvents(emitted, name) {
  return emitted.filter(([eventName]) => eventName === name).length
}

// oxlint-disable-next-line no-new-func
const render = new Function(
  'Vue',
  compile(descriptor.template.content, { mode: 'function', prefixIdentifiers: true }).code
)(Vue)

async function renderForm({
  submitting = false,
  isSubmitting = false,
  hasButtons = true,
  actions
} = {}) {
  const formComponent = {
    ...component,
    data() {
      return {
        ...component.data.call(this),
        submitting
      }
    },
    render
  }
  const app = Vue.createSSRApp({
    render: () =>
      Vue.h(
        formComponent,
        {
          canSubmit: true,
          hasButtons,
          hasReset: false,
          hasSaveContinue: true,
          isSubmitting,
          submitBtnText: 'Submit',
          fields: []
        },
        actions && { 'form-actions': actions }
      )
  })
  app.component('el-button', ElButton)
  app.config.globalProperties.$store = { state: { app: { device: 'desktop' } } }
  app.config.globalProperties.$t = (key) => key
  const html = await renderToString(app)
  return [...html.matchAll(/<button\b[^>]*>/g)].map(([button]) => button)
}

test('重复点击保存并继续添加时，校验未结束前只提交一次', async () => {
  const { vm, validates, emitted } = createForm()

  const first = component.methods.handleSaveContinueClick.call(vm)
  const second = component.methods.handleSaveContinueClick.call(vm)
  assert.equal(vm.submitting, true, '校验进行中必须持有提交锁')
  validates.forEach(({ resolve }) => resolve())
  await Promise.all([first, second])

  assert.equal(validates.length, 1, '提交进行中的重复点击不应再次触发表单校验')
  assert.equal(countEvents(emitted, 'submit'), 1, '重复点击只允许 emit 一次 submit')
  assert.equal(vm.submitting, false, '提交完成后必须释放提交锁')
})

test('validate 失败后释放提交锁，修正后可以再次提交', async () => {
  const { vm, validates, emitted } = createForm()

  const first = component.methods.handleSaveContinueClick.call(vm)
  validates[0].reject(new Error('invalid'))
  await first

  assert.equal(countEvents(emitted, 'invalid'), 1)
  assert.equal(countEvents(emitted, 'submit'), 0)
  assert.equal(vm.submitting, false, '校验失败后必须释放提交锁')

  const retry = component.methods.handleSaveContinueClick.call(vm)
  assert.equal(validates.length, 2, '失败后再次点击应重新触发表单校验')
  validates[1].resolve()
  await retry

  assert.equal(countEvents(emitted, 'submit'), 1)
  assert.equal(vm.submitting, false, '重试成功后必须释放提交锁')
})

test('自定义操作替换默认按钮并能读取当前表单值', async () => {
  const buttons = await renderForm({
    actions: ({ getValues }) => {
      assert.equal(typeof getValues, 'function')
      return Vue.h('button', { class: 'save-template' })
    }
  })
  assert.equal(buttons.length, 1)
  assert.match(buttons[0], /save-template/)
})

test('设置表单关闭默认按钮时，卡片仍可渲染 LDAP 导入操作', async () => {
  const buttons = await renderForm({
    hasButtons: false,
    actions: ({ group }) => Vue.h('button', { class: group.id + '-import' })
  })
  assert.equal(buttons.length, 1)
  assert.match(buttons[0], /ldap-import/)
})

test('提交锁生效时，主提交与保存并继续按钮同时显示 loading 并禁用', async () => {
  const buttons = await renderForm({ submitting: true })
  assert.equal(buttons.length, 2)
  for (const button of buttons) {
    assert.match(button, /\bdisabled\b/)
    assert.match(button, /\bis-loading\b/)
  }
})

test('未提交时两个按钮都保持可用且不显示 loading', async () => {
  const buttons = await renderForm()
  assert.equal(buttons.length, 2)
  for (const button of buttons) {
    assert.doesNotMatch(button, /\bdisabled\b/)
    assert.doesNotMatch(button, /\bis-loading\b/)
  }
})

test('父组件的 isSubmitting 仍会同时锁定两个提交按钮', async () => {
  const buttons = await renderForm({ isSubmitting: true })
  assert.equal(buttons.length, 2)
  for (const button of buttons) {
    assert.match(button, /\bdisabled\b/)
    assert.match(button, /\bis-loading\b/)
  }
})

test('试运行参数只属于本次提交，失败后普通保存不会执行作业', async () => {
  const { vm, validates, emitted, form } = createForm()
  const values = { run_after_save: false, parameters: { path: '/tmp' } }
  form.getFormValue = () => values
  const run = () => vm.submitForm('form', false, { run_after_save: true, parameters: undefined })
  const invalid = run()
  validates[0].reject(new Error('invalid'))
  await invalid
  const save = vm.handlePrimarySubmitClick()
  validates[1].resolve()
  await save
  const valid = run()
  validates[2].resolve()
  await valid
  const submissions = emitted.filter(([name]) => name === 'submit').map(([, value]) => value)
  assert.deepEqual(submissions, [
    { run_after_save: false, parameters: { path: '/tmp' } },
    { run_after_save: true, parameters: undefined }
  ])
  assert.equal(values.run_after_save, false)
})
