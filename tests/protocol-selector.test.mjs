import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import { createRenderer, h, nextTick, ref } from 'vue'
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
  new URL('../src/components/Form/FormFields/ProtocolSelector/ProtocolSettingDialog.vue', import.meta.url),
  'utf8'
)
const dialogScript = parse(dialogSource)
  .descriptor.script.content.replace(/^import .*$/gm, '')
  .replace('export default', 'return')
const dialog = new Function('AutoDataForm', 'Dialog', dialogScript)({}, {})

function submitSettings(protocol, setting) {
  const events = []
  const errors = []
  const vm = {
    ...dialog.methods,
    protocol,
    $t: (key) => key,
    $refs: { dataForm: { setErrors: (value) => errors.push(value) } },
    $emit: (name, value) => {
      events.push([name, value])
      if (name === 'confirm') {
        component.methods.handleSettingConfirm.call({ currentProtocol: protocol }, value)
      }
    }
  }
  vm.onSubmit({ setting })
  return { events, errors }
}

test('SVNC confirms the local port as an integer independently of the protocol port', () => {
  const protocol = { name: 'svnc', port: 5922 }
  for (const input of [5900, '15900', '5900', '1', '65535']) {
    const { events, errors } = submitSettings(protocol, Object.freeze({ vnc_port: input }))
    assert.deepEqual(errors, [])
    assert.deepEqual(events, [
      ['confirm', { setting: { vnc_port: Number(input) } }],
      ['update:visible', false]
    ])
    assert.equal(protocol.port, 5922)
    assert.equal(protocol.setting.vnc_port, Number(input))
  }
})

test('invalid local ports keep the SVNC dialog open without changing the saved value', () => {
  const protocol = { name: 'svnc', port: 5922, setting: { vnc_port: 5900 } }
  for (const input of ['', null, '0', '-1', '65536', '1.5', '1e2', '123abc']) {
    const { events, errors } = submitSettings(protocol, { vnc_port: input })
    assert.deepEqual(events, [])
    assert.ok(errors[0].setting.vnc_port)
    assert.equal(protocol.setting.vnc_port, 5900)
  }
  const ssh = { name: 'ssh', port: 22 }
  submitSettings(ssh, { nc: true })
  assert.deepEqual(ssh.setting, { nc: true })
})
