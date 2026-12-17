import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'

async function loadComponent(name, imports = {}) {
  const source = await readFile(
    new URL(`../src/views/assets/Platform/${name}.vue`, import.meta.url),
    'utf8'
  )
  const script = parse(source)
    .descriptor.script.content.replace(/^import .*$/gm, '')
    .replace('export default', 'return')
  return new Function(...Object.keys(imports), script)(...Object.values(imports))
}

const picker = await loadComponent('PlatformIconSelect', { AvatarUploadField: {} })
const form = await loadComponent('PlatformCreateUpdate', {
  GenericCreateUpdatePage: {},
  platformFieldsMeta: () => ({}),
  updateAutomationParams: () => {}
})

for (const [name, category, type, icon] of [
  ['macOS', 'host', 'unix', 'macos'],
  ['BSD', 'host', 'unix', 'bsd'],
  ['Gateway', 'host', 'linux', 'gateway'],
  ['Vmware-vSphere', 'cloud', 'private', 'vmware']
]) {
  test(`drawer clone of ${name} preserves its effective icon on submit`, async () => {
    let payload
    const vm = {
      $attrs: {},
      $context: { get: (key) => (key === 'action' ? 'clone' : undefined) },
      $t: (key) => key,
      fieldsMeta: { icon: { el: {} } },
      method: 'post',
      iUrl: '/platforms/?clone_from=1',
      $axios: { post: async (url, values) => (payload = values) }
    }
    const formState = form.data.call(vm)
    const value = formState.afterGetFormValue({
      name,
      category: { value: category },
      type: { value: type },
      icon: '',
      resolved_icon: icon,
      default_icon_url: `/static/${icon}.png`,
      icon_url: `/static/${icon}.png`,
      protocols: [{ name: 'ssh', port: 22 }]
    })
    assert.equal(value.icon, icon)
    assert.equal(vm.fieldsMeta.icon.el.defaultIconUrl, '')
    await formState.performSubmit.call(vm, value)
    assert.equal(payload.icon, icon)
    assert.equal(payload.icon_upload, null)
  })
}

test('canceling an upload restores the previous builtin or stored image', () => {
  for (const previous of ['', 'ubuntu', '/media/img/platform-icons/previous.png']) {
    const updates = []
    const vm = {
      modelValue: previous,
      previousIcon: '',
      $emit: (event, value) => {
        updates.push(value)
        vm.modelValue = value
      }
    }
    const select = picker.computed.uploadValue.set.bind(vm)
    select(new File(['png'], 'first.png', { type: 'image/png' }))
    select(new File(['png'], 'replacement.png', { type: 'image/png' }))
    select(previous.startsWith('/') ? previous : '')
    assert.equal(updates.at(-1), previous)
  }
})

test('invalid uploads leave the current icon unchanged', () => {
  const errors = []
  const vm = {
    modelValue: 'ubuntu',
    $t: (key) => key,
    $emit: () => assert.fail('Invalid file must not change the form'),
    $message: { error: (message) => errors.push(message) }
  }
  for (const file of [
    new File(['<svg/>'], 'icon.svg', { type: 'image/svg+xml' }),
    new File([new Uint8Array(1024 * 1024 + 1)], 'big.png', { type: 'image/png' })
  ])
    picker.computed.uploadValue.set.call(vm, file)
  assert.equal(errors.length, 2)
})

function submitter(request) {
  const vm = {
    $t: (key) => key,
    $axios: { patch: request },
    method: 'patch',
    iUrl: '/platforms/42/'
  }
  return form.data.call(vm).performSubmit.bind(vm)
}

test('builtin selection clears uploads and an unchanged stored image is preserved', async () => {
  const calls = []
  const submit = submitter(async (url, values) => calls.push({ url, values }))
  const protocols = [{ name: 'ssh', port: 22 }]
  await submit({ icon: 'debian', name: 'test', protocols })
  assert.deepEqual(calls[0], {
    url: '/platforms/42/',
    values: { name: 'test', protocols, icon: 'debian', icon_upload: null }
  })
  await submit({ icon: '/media/img/platform-icons/existing.png', name: 'test', protocols })
  assert.deepEqual(calls[1].values, { name: 'test', protocols })
})

test('image validation errors appear beside the visible icon field', async () => {
  const error = { response: { status: 400, data: { icon_upload: ['Too many pixels'] } } }
  await assert.rejects(
    submitter(async () => {
      throw error
    })({ icon: '' }),
    (result) => {
      assert.equal(result, error)
      assert.deepEqual(result.response.data.icon, ['Too many pixels'])
      return true
    }
  )
})
