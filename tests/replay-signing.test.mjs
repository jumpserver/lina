import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { rootCertificates } from 'node:tls'
import { runInNewContext } from 'node:vm'
import { compileScript, parse } from '@vue/compiler-sfc'
import { transformSync } from 'esbuild'
import * as Vue from 'vue'
import { validateCertificateBundle } from '../src/components/Settings/certificateDer.js'
import { terminalTabs } from '../src/views/settings/menuTabs.js'

function loadComponent(name, request, hooks = {}, globals = {}) {
  const path = new URL(`../src/${name}.vue`, import.meta.url)
  const { descriptor } = parse(readFileSync(path, 'utf8'))
  const script = compileScript(descriptor, { id: name })
  const dependencies = {
    vue: { ...Vue, useId: () => 'test', onBeforeUnmount() {}, ...hooks },
    'vue-i18n': { useI18n: () => ({ t: (key) => key }) },
    '@/components/Settings/certificateDer.js': { validateCertificateBundle },
    '@/utils/request': request
  }
  const module = { exports: {} }
  runInNewContext(transformSync(script.content, { format: 'cjs' }).code, {
    ...globals,
    module,
    require: (id) => dependencies[id] || {}
  })
  return module.exports.default
}

function loadView(name, request, hooks) {
  return loadComponent(`views/settings/Terminal/${name}`, request, hooks).setup
}

test('returning to the certificate tab ignores the previous response', async () => {
  const pending = []
  let activate, deactivate
  const setup = loadView(
    'ReplaySignature',
    {
      get: () => new Promise((resolve) => pending.push(resolve))
    },
    {
      onActivated: (handler) => {
        activate = handler
      },
      onDeactivated: (handler) => {
        deactivate = handler
      }
    }
  )
  const view = setup({}, { expose() {} })
  const first = activate()
  deactivate()
  const next = activate()
  pending[1]({ fingerprint: 'current' })
  await next
  pending[0]({ fingerprint: 'old' })
  await first
  assert.equal(view.current.value.fingerprint, 'current')
})

test('invalid imports stay local and rejected rotations leave the dialog open', async () => {
  const events = []
  const requests = []
  const setup = loadView('ReplayCertificateDialog', {
    async post(_, payload) {
      requests.push(payload)
      throw new Error('stale certificate')
    }
  })
  const props = { action: { name: 'import' }, current: { fingerprint: 'old' }, url: '/test' }
  const view = setup(props, { expose() {}, emit: (name) => events.push(name) })
  await assert.rejects(view.preview('invalid', 'chain.pem'))
  assert.equal(requests.length, 0)
  const content = rootCertificates.slice(0, 2).join('\n')
  view.candidate.value = { content, summary: { certificates: [{}] } }
  await view.submit()
  assert.equal(requests.length, 1)
  assert.equal(requests[0].fingerprint, 'old')
  assert.equal(view.saving.value, false)
  assert.equal(view.failed.value, true)
  assert.deepEqual(events, [])
})

for (const mode of ['upload', 'paste']) {
  test(`replacing a certificate by ${mode} invalidates pending and completed previews`, async () => {
    const first = Promise.withResolvers()
    const requests = []
    const setup = loadView('ReplayCertificateDialog', {
      post(_, payload) {
        requests.push(payload.action)
        return first.promise
      }
    })
    const view = setup({ action: { name: 'import' }, current: {} }, { expose() {}, emit() {} })
    let preview
    const { methods } = loadComponent(
      'components/Settings/SettingsCertificateInput',
      null,
      {},
      {
        TextEncoder,
        setTimeout: (fn) => {
          preview = fn
        },
        clearTimeout() {}
      }
    )
    const input = {
      ...methods,
      version: 0,
      maxBytes: 16384,
      preview: view.preview,
      $t: (key) => key,
      $emit: (_, value) => {
        view.candidate.value = value
      }
    }
    const replace = (text) =>
      mode === 'paste'
        ? input.setContent(text, '')
        : input.readFile({ target: { files: [new File([text], 'chain.pem')] } })
    const bundle = rootCertificates.slice(0, 2).join('\n')
    await replace(bundle)
    const late = preview()
    await replace('invalid')
    await preview()
    first.resolve({ certificates: [{}] })
    await late
    assert.equal(view.valid.value, false)
    await view.submit()

    await replace(bundle)
    await preview()
    assert.equal(view.valid.value, true)
    await replace('x'.repeat(input.maxBytes + 1))
    assert.equal(view.valid.value, false)
    await view.submit()
    assert.deepEqual(requests, ['preview', 'preview'])
  })
}

test('recording certificate management uses the Terminal settings permission in both editions', () => {
  for (const hasValidLicense of [false, true]) {
    for (const allowed of [false, true]) {
      const tabs = terminalTabs({
        $t: (key) => key,
        $store: { getters: { hasValidLicense } },
        $hasPerm: (permission) => permission === 'settings.change_terminal' && allowed
      })
      const tab = tabs.find((item) => item.name === 'ReplaySignature')
      assert.equal(tab.title, 'ReplaySigning.Title')
      assert.equal(tab.hidden(), !allowed)
    }
  }
})

test('recording preview accepts only complete public certificate blocks', () => {
  const [leaf, root] = rootCertificates
  const bundle = ` ${leaf}\n\n${root}\n`
  assert.doesNotThrow(() => validateCertificateBundle(bundle.replaceAll('\n', '\r\n')))
  for (const input of [
    '',
    'notes',
    'PuTTY-User-Key-File-3: ssh-rsa',
    leaf,
    `${leaf}\n${root.slice(0, -12)}`,
    Array(7).fill(leaf).join('\n'),
    `notes\n${bundle}`,
    `${bundle}notes`,
    `${leaf}\nnotes\n${root}`,
    `${bundle}\n-----BEGIN PRIVATE KEY-----`,
    `${leaf}\n-----BEGIN CERTIFICATE-----\ndGV4dA==\n-----END CERTIFICATE-----`,
    `${leaf}\n${root.replace('\n-----END', '-----END')}`
  ]) {
    assert.throws(() => validateCertificateBundle(input))
  }
})
