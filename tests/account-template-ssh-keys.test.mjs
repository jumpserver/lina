import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'

const read = (path) => readFile(new URL('../src/' + path, import.meta.url), 'utf8')
const templatePath = 'views/accounts/AccountTemplate/'
async function component(path, deps = {}) {
  const script = parse(await read(path))
    .descriptor.script.content.replace(/^import .*$/gm, '')
    .replace('export default', 'return')
  return new Function(...Object.keys(deps), script)(...Object.values(deps))
}

const rules = await component(templatePath + 'SshKeyRules.vue')
const clean = new Function(
  'encryptPassword',
  (await read(templatePath + 'const.js')).replace(/^import .*$/gm, '').replaceAll('export ', '') +
    '\nreturn cleanTemplateForm'
)((value) => 'encrypted-' + value)

test('algorithm changes reset the size and never carry bits into Ed25519', () => {
  const vm = {
    modelValue: {},
    originalRules: { algorithm: 'rsa', bits: 2048 },
    $emit(event, value) {
      assert.equal(event, 'update:modelValue')
      this.modelValue = value
    }
  }
  for (const [name, getter] of Object.entries(rules.computed)) {
    Object.defineProperty(vm, name, { get: getter })
  }
  assert.equal(vm.algorithm, 'rsa')
  assert.equal(vm.bits, 2048)
  assert.equal(vm.changed, false)
  assert.deepEqual(vm.sizes, [2048, 3072, 4096])
  rules.methods.changeBits.call(vm, 4096)
  assert.equal(vm.changed, true)
  rules.methods.changeAlgorithm.call(vm, 'ecdsa')
  assert.deepEqual(vm.sizes, [256, 384, 521])
  assert.equal(vm.bits, 256)
  rules.methods.changeBits.call(vm, 521)
  assert.deepEqual(vm.modelValue, { algorithm: 'ecdsa', bits: 521 })
  rules.methods.changeAlgorithm.call(vm, 'ed25519')
  assert.deepEqual(vm.modelValue, { algorithm: 'ed25519' })
  assert.deepEqual(vm.sizes, [])
  rules.methods.changeAlgorithm.call(vm, 'rsa')
  assert.equal(vm.changed, false)
})

test('only random SSH templates submit key rules, without stale credentials', () => {
  const random = { secret_type: 'ssh_key', secret_strategy: 'random' }
  const ssh_key_rules = { algorithm: 'ed25519' }
  assert.deepEqual(clean({ ...random, ssh_key_rules: {} }).ssh_key_rules, {
    algorithm: 'rsa',
    bits: 2048
  })
  assert.deepEqual(
    clean({
      ...random,
      ssh_key_rules,
      password_rules: {},
      secret: 'old',
      ssh_key: 'old',
      passphrase: 'old'
    }),
    { ...random, ssh_key_rules }
  )
  assert.deepEqual(clean({ ...random, ssh_key_rules, secret_type: 'password' }), {
    secret_type: 'password',
    secret_strategy: 'random'
  })
  assert.deepEqual(
    clean({ ...random, ssh_key_rules, secret_strategy: 'specific', ssh_key: 'custom' }),
    { secret_type: 'ssh_key', secret_strategy: 'specific', secret: 'encrypted-custom' }
  )
})

test('public key downloads have their own extension and use the credential access guard', async () => {
  const downloads = []
  const formatter = await component('components/Table/TableFormatters/SecretViewerFormatter.vue', {
    BaseFormatter: {},
    mapGetters: () => ({}),
    downloadText: (...args) => downloads.push(args)
  })
  const vm = {
    name: 'account',
    realValue: 'ssh-ed25519 example',
    formatterArgs: formatter.props.formatterArgsDefault.default(),
    getAccountSecret: async () => false
  }
  assert.equal(vm.formatterArgs.downloadExtension, '.txt')
  vm.formatterArgs.downloadExtension = '.pub'
  await formatter.methods.onDownload.call(vm)
  assert.deepEqual(downloads, [])
  vm.getAccountSecret = async () => true
  await formatter.methods.onDownload.call(vm)
  assert.deepEqual(downloads, [[vm.realValue, 'account.pub']])
})

test('the dialog shows the effective key algorithm, never the configured template rules', async () => {
  const view = await component('components/Apps/AccountListTable/ViewSecret.vue', {
    Dialog: {},
    PasswordHistoryDialog: {},
    SecretViewerFormatter: {},
    mapGetters: () => ({})
  })
  const vm = {
    secretType: 'ssh_key',
    type: 'account',
    secretInfo: { ssh_key_rules: { algorithm: 'rsa' }, spec_info: {} }
  }
  for (const name of ['publicKey', 'keyAlgorithm', 'showFingerprints']) {
    Object.defineProperty(vm, name, { get: view.computed[name] })
  }
  assert.equal(vm.keyAlgorithm, '')
  for (const [id, bits, label] of [
    ['ssh-ed25519', 256, 'Ed25519'],
    ['ssh-rsa', 3072, 'RSA 3072'],
    ['ecdsa-sha2-nistp384', 384, 'ECDSA P-384']
  ]) {
    vm.secretInfo.spec_info = {
      public_key: id + ' example',
      ssh_key_algorithm: id,
      ssh_key_bits: bits
    }
    assert.equal(vm.keyAlgorithm, label)
  }
  vm.vaultUnavailable = true
  assert.equal(vm.keyAlgorithm, '')
  vm.vaultUnavailable = false
  vm.type = 'personal'
  assert.equal(vm.keyAlgorithm, '')
})
