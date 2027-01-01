import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import { mapGetters } from 'vuex'

const source = await readFile(
  new URL('../src/layout/components/NavHeader/About.vue', import.meta.url),
  'utf8'
)
const { descriptor } = parse(source)
const component = new Function(
  'defaultLogo',
  'isDefaultInterfaceLogo',
  'Dialog',
  'mapGetters',
  descriptor.script.content.replace(/^import .*$/gm, '').replace('export default', 'return')
)('default-logo.svg', () => true, {}, mapGetters)

function createVm(publicSettings) {
  const vm = {
    $store: { getters: { publicSettings } },
    $t: (key) => `t:${key}`,
    $tc: (key) => `tc:${key}`
  }
  for (const [name, getter] of Object.entries(component.computed)) {
    Object.defineProperty(vm, name, { get: () => getter.call(vm) })
  }
  return vm
}

test('About dialog displays FIT2CLOUD copyright from backend and handles missing license info', () => {
  const vm = createVm({
    XPACK_ENABLED: false,
    XPACK_LICENSE_INFO: { corporation: '© 2014-2026 FIT2CLOUD 飞致云' }
  })
  assert.equal(vm.copyright, '© 2014-2026 FIT2CLOUD 飞致云')

  const otherVm = createVm({
    XPACK_ENABLED: false,
    XPACK_LICENSE_INFO: { corporation: 'Acme Corp' }
  })
  assert.equal(otherVm.copyright, '')

  const emptyVm = createVm({ XPACK_ENABLED: false })
  assert.equal(emptyVm.copyright, '')
})

test('About dialog localizes the Copyright label across all locale files', async () => {
  const vm = createVm({
    XPACK_ENABLED: false,
    XPACK_LICENSE_INFO: { corporation: '© 2014-2026 FIT2CLOUD 飞致云' }
  })
  const copyrightItem = vm.items.find((item) => item.key === 'copyright')
  assert.deepEqual(copyrightItem, {
    key: 'copyright',
    label: 't:Copyright',
    value: '© 2014-2026 FIT2CLOUD 飞致云',
    has: true
  })

  const locales = ['en', 'zh', 'zh_hant', 'ja', 'ko', 'ru', 'fr', 'es', 'pt_br', 'vi']
  for (const locale of locales) {
    const raw = await readFile(new URL(`../src/i18n/langs/${locale}.json`, import.meta.url), 'utf8')
    const messages = JSON.parse(raw)
    assert.equal(typeof messages.Copyright, 'string', `${locale} should define Copyright`)
    assert.ok(messages.Copyright.trim().length > 0, `${locale} Copyright should be non-empty`)
  }
})
