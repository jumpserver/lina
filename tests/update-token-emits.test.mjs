import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { before, test } from 'node:test'
import { compileTemplate, parse } from '@vue/compiler-sfc'
import { transformSync } from 'esbuild'

// The compiled template requires 'vue' through CommonJS, so the test uses the
// same module instance for the renderer and render helpers.
const require = createRequire(import.meta.url)
const { createRenderer, h, nextTick } = require('vue')

const source = await readFile(
  new URL('../src/components/Form/FormFields/UpdateToken.vue', import.meta.url),
  'utf8'
)
const { descriptor } = parse(source)

const GENERATED_PASSWORD = 'generated-password'
const component = new Function(
  'randomString',
  descriptor.script.content.replace(/^import .*$/gm, '').replace('export default', 'return')
)(() => GENERATED_PASSWORD)

const template = compileTemplate({
  source: descriptor.template.content,
  filename: 'UpdateToken.vue',
  id: 'update-token-test'
})
before(() => {
  assert.deepEqual(template.errors, [])
})
const templateModule = { exports: {} }
new Function('module', 'exports', 'require', transformSync(template.code, { format: 'cjs' }).code)(
  templateModule,
  templateModule.exports,
  require
)
const UpdateToken = { ...component, render: templateModule.exports.render }

// Minimal in-memory renderer: elements keep their props so tests can fire handlers.
const { createApp } = createRenderer({
  createElement: (tag) => ({ tag, props: {}, children: [], parent: null }),
  createText: (text) => ({ text, parent: null }),
  createComment: (text) => ({ comment: text, parent: null }),
  setText: (node, text) => {
    node.text = text
  },
  setElementText: (node, text) => {
    node.children = [{ text, parent: node }]
  },
  insert: (child, parent, anchor) => {
    child.parent = parent
    const index = anchor ? parent.children.indexOf(anchor) : -1
    if (index === -1) parent.children.push(child)
    else parent.children.splice(index, 0, child)
  },
  remove: (child) => {
    const siblings = child.parent?.children
    if (siblings) siblings.splice(siblings.indexOf(child), 1)
    child.parent = null
  },
  parentNode: (node) => node.parent,
  nextSibling: (node) => {
    const siblings = node.parent?.children || []
    return siblings[siblings.indexOf(node) + 1] || null
  },
  patchProp: (node, key, _prev, next) => {
    node.props[key] = next
  }
})

function findElement(node, predicate) {
  if (predicate(node)) return node
  for (const child of node.children || []) {
    const found = findElement(child, predicate)
    if (found) return found
  }
  return null
}

function mountUpdateToken() {
  const emitted = []
  let input = null
  const ElInputStub = {
    props: ['modelValue'],
    emits: ['update:modelValue', 'change', 'blur'],
    setup(props, { emit, slots }) {
      // Mirrors el-input: typing emits update:modelValue, blur emits change.
      input = {
        type: (value) => emit('update:modelValue', value),
        blur: () => {
          emit('change', props.modelValue)
          emit('blur')
        }
      }
      return () => h('div', { class: 'el-input' }, slots.append?.())
    }
  }

  const root = { tag: 'root', props: {}, children: [] }
  const app = createApp({
    render: () =>
      h(UpdateToken, {
        value: '',
        onInput: (value) => emitted.push(value),
        // DataForm also binds change; UpdateToken must not forward it.
        onChange: (value) => emitted.push(value)
      })
  })
  app.config.globalProperties.$route = { path: '/accounts/accounts/create' }
  app.component('el-input', ElInputStub)
  app.component('el-button', { render: () => null })
  app.mount(root)
  return { emitted, input, root }
}

test('UpdateToken notifies the form once when typing and blurring', async () => {
  const { emitted, input } = mountUpdateToken()

  input.type('  secret  ')
  await nextTick()
  assert.deepEqual(emitted, ['secret'])

  input.blur()
  await nextTick()
  assert.deepEqual(emitted, ['secret'], 'blur must not re-emit the same value')
})

test('UpdateToken notifies the form once for a generated password', async () => {
  const { emitted, root } = mountUpdateToken()
  const refresh = findElement(root, (node) => node.props?.class === 'update-token__refresh')
  assert.ok(refresh, 'refresh button must render in the append slot')

  refresh.props.onClick()
  await nextTick()
  assert.deepEqual(emitted, [GENERATED_PASSWORD])
})
