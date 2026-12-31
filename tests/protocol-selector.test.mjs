import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import { createRenderer, defineAsyncComponent, h, markRaw, nextTick, ref } from 'vue'
const source = await readFile(
  new URL('../src/components/Form/FormFields/ProtocolSelector/index.vue', import.meta.url),
  'utf8'
)
const script = parse(source)
  .descriptor.script.content.replace(/^import .*$/gm, '')
  .replace('export default', 'return')
const component = new Function('ProtocolSettingDialog', script)({})
component.render = () => null

async function mountSelector(t, settingReadonly = false) {
  const model = ref([
    { name: 'ssh', port: 22 },
    { name: 'sftp', port: 22 }
  ])
  const selector = ref()
  const inputs = []
  const renderer = createRenderer({
    createComment: () => ({}),
    insert() {},
    remove() {},
    parentNode: () => null,
    nextSibling: () => null
  })
  const choices = [
    { name: 'ssh', port: 22 },
    { name: 'sftp', port: 22 },
    { name: 'telnet', port: 23, setting: { timeout: 10 } }
  ]
  const app = renderer.createApp({
    render: () =>
      h(component, {
        ref: selector,
        modelValue: model.value,
        choices,
        settingReadonly,
        'onUpdate:modelValue': (value) => {
          model.value = value
        },
        onInput: (value) => inputs.push(JSON.parse(JSON.stringify(value)))
      })
  })
  app.config.globalProperties.$log = { debug() {} }
  app.mount({})
  t.after(() => app.unmount())
  await new Promise((resolve) => setTimeout(resolve, 0))
  await nextTick()
  return { model, selector, inputs }
}

test('platform protocol additions and deletions update the parent model and legacy input', async (t) => {
  const { model, selector, inputs } = await mountSelector(t)
  selector.value.handleAdd(1)
  await nextTick()
  assert.deepEqual(
    model.value.map((item) => item.name),
    ['ssh', 'sftp', 'telnet']
  )
  assert.deepEqual(inputs.at(-1), JSON.parse(JSON.stringify(model.value)))
  selector.value.handleDelete(1)
  await nextTick()
  assert.deepEqual(
    model.value.map((item) => item.name),
    ['ssh', 'telnet']
  )
  assert.deepEqual(inputs.at(-1), JSON.parse(JSON.stringify(model.value)))
})

test('asset protocol changes emit only names and ports through both supported events', async (t) => {
  const { model, selector, inputs } = await mountSelector(t, true)
  selector.value.handleAdd(1)
  await nextTick()
  const expected = [
    { name: 'ssh', port: 22 },
    { name: 'sftp', port: 22 },
    { name: 'telnet', port: 23 }
  ]
  assert.deepEqual(JSON.parse(JSON.stringify(model.value)), expected)
  assert.deepEqual(inputs.at(-1), expected)
})

test('ldap port follows the security mode unless it was customised', async (t) => {
  const { selector } = await mountSelector(t)
  const confirm = (protocol, setting) => {
    selector.value.currentProtocol = protocol
    selector.value.handleSettingConfirm({ setting })
    return protocol.port
  }
  assert.equal(confirm({ name: 'ldap', port: 636 }, { security: 'starttls' }), 389)
  assert.equal(confirm({ name: 'ldap', port: '636' }, { security: 'starttls' }), 389)
  assert.equal(confirm({ name: 'ldap', port: 389 }, { security: 'ldaps' }), 636)
  assert.equal(confirm({ name: 'ldap', port: 3269 }, { security: 'starttls' }), 3269)
  assert.equal(confirm({ name: 'ldap', port: 636 }, { security: 'ldaps' }), 636)
})

const dialogSource = await readFile(
  new URL(
    '../src/components/Form/FormFields/ProtocolSelector/ProtocolSettingDialog.vue',
    import.meta.url
  ),
  'utf8'
)
const dialogScript = parse(dialogSource)
  .descriptor.script.content.replace(/^import .*$/gm, '')
  .replace('export default', 'return')
const dialog = new Function(
  'AutoDataForm',
  'Dialog',
  'defineAsyncComponent',
  'markRaw',
  'JsonEditorPlaceholder',
  dialogScript
)({}, {}, defineAsyncComponent, markRaw, {})

test('SVNC uses an integer input for the local port and keeps the protocol port separate', async (t) => {
  const protocol = { name: 'svnc', port: 5922 }
  const { config } = dialog.data.call({ protocol, $context: { get: () => null }, $t: (key) => key })
  const field = config.fieldsMeta.setting.fieldsMeta.vnc_port
  assert.equal(field.type, 'input-number')
  assert.equal(field.el.align, 'left')
  assert.equal(field.el.style.width, '100%')
  assert.equal(field.el.precision, 0)
  assert.equal(field.el.valueOnClear, 5900)
  assert.deepEqual([field.el.min, field.el.max], [1, 65535])

  const { selector } = await mountSelector(t)
  selector.value.currentProtocol = protocol
  for (const port of [5900, 15900, 5900, 1, 65535]) {
    selector.value.handleSettingConfirm({ setting: { vnc_port: port } })
    assert.equal(protocol.port, 5922)
    assert.equal(protocol.setting.vnc_port, port)
  }
})
