import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'

const DEFAULT_SUPPORT_URL = 'https://www.lxware.hk/pages/about'
const ZH_SUPPORT_URL = 'https://jsj.top/f/sQ91MK'

const source = await readFile(
  new URL('../src/layout/components/NavHeader/Help.vue', import.meta.url),
  'utf8'
)
const { descriptor } = parse(source)

function loadHelpComponent({ locale, opened = [] }) {
  const script = descriptor.script.content
    .replace(/^import .*$/gm, '')
    .replaceAll('import.meta.env', 'env')
    .replace('export default', 'return')
  return new Function(
    'getI18nLocale',
    'helpDocumentUrl',
    'openDownloads',
    'openHeaderLink',
    'About',
    'HeaderDropdown',
    'env',
    script
  )(
    () => locale,
    () => '',
    () => {},
    (url) => opened.push(url),
    {},
    {},
    {}
  )
}

function createVm(component, publicSettings) {
  const vm = {
    visible: false,
    $store: {
      getters: {
        publicSettings,
        hasValidLicense: true
      }
    }
  }
  for (const [name, getter] of Object.entries(component.computed)) {
    Object.defineProperty(vm, name, { get: getter })
  }
  return vm
}

test('Help template hides the Support entry when supportUrl is empty', () => {
  assert.match(descriptor.template.content, /<el-dropdown-item\s+v-if="supportUrl"\s+command="support">/)
})

test('supportUrl localizes only the built-in default for Simplified Chinese', () => {
  const zhOpened = []
  const zhComp = loadHelpComponent({ locale: 'zh', opened: zhOpened })
  const zhVm = createVm(zhComp, { HELP_SUPPORT_URL: DEFAULT_SUPPORT_URL })
  assert.equal(zhVm.supportUrl, ZH_SUPPORT_URL)
  zhComp.methods.handleCommand.call(zhVm, 'support')
  assert.deepEqual(zhOpened, [ZH_SUPPORT_URL])

  const enOpened = []
  const enComp = loadHelpComponent({ locale: 'en', opened: enOpened })
  const enVm = createVm(enComp, { HELP_SUPPORT_URL: DEFAULT_SUPPORT_URL })
  assert.equal(enVm.supportUrl, DEFAULT_SUPPORT_URL)
  enComp.methods.handleCommand.call(enVm, 'support')
  assert.deepEqual(enOpened, [DEFAULT_SUPPORT_URL])

  const hantComp = loadHelpComponent({ locale: 'zh_hant' })
  const hantVm = createVm(hantComp, { HELP_SUPPORT_URL: DEFAULT_SUPPORT_URL })
  assert.equal(hantVm.supportUrl, DEFAULT_SUPPORT_URL)
})

test('supportUrl preserves custom administrator URLs across locales', () => {
  const customUrl = 'https://support.example.com'
  for (const locale of ['zh', 'en', 'zh_hant']) {
    const opened = []
    const comp = loadHelpComponent({ locale, opened })
    const vm = createVm(comp, { HELP_SUPPORT_URL: customUrl })
    assert.equal(vm.supportUrl, customUrl)
    comp.methods.handleCommand.call(vm, 'support')
    assert.deepEqual(opened, [customUrl])
  }
})

test('supportUrl stays empty and does not navigate when HELP_SUPPORT_URL is cleared', () => {
  for (const locale of ['zh', 'en']) {
    for (const value of ['', null, undefined, '   ']) {
      const opened = []
      const comp = loadHelpComponent({ locale, opened })
      const vm = createVm(comp, { HELP_SUPPORT_URL: value })
      assert.equal(vm.supportUrl, '')
      comp.methods.handleCommand.call(vm, 'support')
      assert.deepEqual(opened, [])
    }
  }
})
