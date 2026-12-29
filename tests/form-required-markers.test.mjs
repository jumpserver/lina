import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import { compile } from '@vue/compiler-dom'
import { renderToString } from '@vue/server-renderer'
import { ElForm, ElFormItem, ID_INJECTION_KEY } from 'element-plus'
import * as Vue from 'vue'

const source = await readFile(
  new URL(
    '../src/components/Form/DataForm/components/el-form-renderer/components/render-form-item.vue',
    import.meta.url
  ),
  'utf8'
)
const { descriptor } = parse(source)
const script = descriptor.script.content
  .replace(/^import .*$/gm, '')
  .replace('export default', 'return')
const deps = {
  markRaw: Vue.markRaw,
  toRaw: Vue.toRaw,
  inject: Vue.inject,
  FORM_RENDERER_KEY: Symbol('form'),
  _includes: (items, key) => items.includes(key),
  _frompairs: Object.fromEntries,
  _topairs: Object.entries,
  getEnableWhenStatus: () => true,
  noop() {}
}
const Field = new Function(...Object.keys(deps), script)(...Object.values(deps))
Field.directives = { sanitize: {} }
Field.render = new Function(
  'Vue',
  compile(descriptor.template.content, {
    mode: 'function',
    prefixIdentifiers: true,
    isCustomElement: (tag) => (tag.startsWith('el-') && tag !== 'el-form-item') || tag === 'Warning'
  }).code
)(Vue)

async function renderField(data, value = {}, collapsed = false) {
  const fields = []
  const formItem = Vue.defineComponent({
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      fields.push(attrs)
      return () => Vue.h(ElFormItem, attrs, slots)
    }
  })
  const field = { id: 'account', label: 'Account', component: 'input', ...data }
  const app = Vue.createSSRApp({
    render: () =>
      Vue.h(ElForm, { model: value }, () => Vue.h(Field, { data: field, value, collapsed }))
  })
  app.provide(ID_INJECTION_KEY, { prefix: 1, current: 0 })
  app.component('el-form-item', formItem)
  const html = await renderToString(app)
  assert.equal(fields[0].rules, data.rules, 'marker must preserve the existing validation rules')
  assert.equal(
    fields[0].required,
    undefined,
    'marker must not inject an Element Plus required validator'
  )
  return html
}

test('explicit required fields display their marker without hiding it or adding validation', async () => {
  const rules = [{ validator: (_, value, done) => done() }]
  const html = await renderField({ required: true, rules })
  assert.match(html, /class="[^"]*\bis-required\b/)
  assert.doesNotMatch(html, /is-no-asterisk/)
})

test('conditional markers follow form values and standard required rules still display', async () => {
  const data = { required: (value) => !value.nodes.length, rules: [] }
  for (const nodes of [[], ['node-a'], []]) {
    const html = await renderField(data, { nodes })
    assert.equal(/class="[^"]*\bis-required\b/.test(html), !nodes.length)
  }
  const html = await renderField({ rules: [{ required: true }] })
  assert.match(html, /class="[^"]*\bis-required\b/)
  assert.doesNotMatch(await renderField({ required: false, rules: [] }), /\bis-required\b/)
})

test('deferred controls keep their validation rules registered while collapsed', async () => {
  const data = { deferUntilExpanded: true, rules: [{ required: true }] }
  assert.doesNotMatch(await renderField(data, {}, true), /<input/)
  assert.match(await renderField(data), /<input/)
  assert.match(await renderField({ rules: data.rules }, {}, true), /<input/)
})

test('a deferred control mounts once and keeps its draft across subsequent folds', async (t) => {
  const collapsed = Vue.ref(true)
  const controls = []
  const data = {
    id: 'parameters',
    deferUntilExpanded: true,
    component: {
      data: () => ({ draft: '' }),
      mounted() {
        controls.push(this)
      },
      render: () => null
    }
  }
  const renderer = Vue.createRenderer({
    createElement: () => ({ style: {} }),
    createComment: () => ({}),
    createText: () => ({}),
    insert() {},
    remove() {},
    patchProp() {},
    nextSibling: () => null,
    parentNode: () => null
  })
  const app = renderer.createApp({
    render: () => Vue.h(Field, { data, collapsed: collapsed.value })
  })
  app.component('el-form-item', {
    render() {
      return Vue.h('div', this.$slots.default())
    }
  })
  app.mount({})
  t.after(() => app.unmount())
  assert.equal(controls.length, 0)
  collapsed.value = false
  await Vue.nextTick()
  assert.equal(controls.length, 1)
  controls[0].draft = 'value'
  collapsed.value = true
  await Vue.nextTick()
  collapsed.value = false
  await Vue.nextTick()
  assert.equal(controls.length, 1)
  assert.equal(controls[0].draft, 'value')
})
