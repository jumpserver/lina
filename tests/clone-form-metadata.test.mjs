import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import lodash from 'lodash'
import { getAssetAddressKey } from '../src/utils/ip.js'
import { normalizeExtraAddressType } from '../src/views/assets/extraAddresses.js'

async function loadComponent(path, dependencies) {
  const source = await readFile(new URL(`../src/${path}.vue`, import.meta.url), 'utf8')
  const script = parse(source)
    .descriptor.script.content.replace(/^import .*$/gm, '')
    .replace('export default', 'return')
  return new Function(...Object.keys(dependencies), script)(...Object.values(dependencies))
}

const commonSource = await readFile(
  new URL('../src/utils/common/index.js', import.meta.url),
  'utf8'
)
const getUpdateObjURL = new Function(
  'location',
  commonSource.match(/export function getUpdateObjURL\([\s\S]*?\n\}/)[0].replace('export ', '') +
    '\nreturn getUpdateObjURL'
)({ origin: 'http://localhost' })
const component = await loadComponent('layout/components/GenericCreateUpdateForm/index', {
  AutoDataForm: {},
  getUpdateObjURL,
  _: lodash
})

function form(action, context = {}) {
  const values = { id: 'source-id', action, ...context }
  const vm = {
    ...component.data(),
    ...component.methods,
    url: '/api/v1/assets/databases/?platform=42',
    submitMethod: null,
    cloneNameSuffix: 'duplicate',
    $context: { get: (key) => values[key] },
    $emit() {},
    $log: { debug() {} },
    initial: {},
    needGetObjectDetail: null,
    action,
    actionId: values.id,
    drawer: Boolean(action)
  }
  vm.getUrl = component.props.getUrl.default.bind(vm)
  vm.setMethod()
  Object.defineProperty(vm, 'iUrl', { get: () => vm.getUrl() })
  return vm
}

test('asset clones use the same POST metadata endpoint as creation and retain source values', async () => {
  const vm = form('clone')
  const sourceAsset = {
    name: 'postgresql ssl require',
    address: '172.16.200.30',
    platform: { id: 42, name: 'PostgreSQL' },
    pg_ssl_mode: { value: 'require', label: 'Require' }
  }
  const requests = []
  vm.$axios = {
    get: async (url) => {
      requests.push(url)
      return lodash.cloneDeep(sourceAsset)
    }
  }
  const cloned = await vm.getFormValue()
  assert.deepEqual(requests, ['/api/v1/assets/databases/source-id/?platform=42'])
  assert.equal(cloned.name, 'postgresql ssl require-duplicate')
  assert.equal(cloned.address, sourceAsset.address)
  assert.deepEqual(cloned.platform, sourceAsset.platform)
  assert.deepEqual(cloned.pg_ssl_mode, sourceAsset.pg_ssl_mode)
  assert.equal(vm.method, 'post')
  const cloneUrl = new URL(vm.iUrl, 'http://localhost')
  const createUrl = new URL(form('create', { id: '' }).iUrl, 'http://localhost')
  assert.equal(cloneUrl.pathname, createUrl.pathname)
  assert.equal(cloneUrl.searchParams.get('platform'), '42')
  assert.equal(cloneUrl.searchParams.get('clone_from'), 'source-id')
  const submitted = []
  vm.$axios.post = async (url, values) => submitted.push({ url, values })
  await component.props.performSubmit.default.call(vm, cloned)
  assert.equal(submitted[0].url, vm.iUrl)
  assert.deepEqual(submitted[0].values, cloned)
})

test('update drawers and standalone update pages still use the detail endpoint', () => {
  for (const action of ['update', '']) {
    const vm = form(action)
    assert.equal(vm.method, 'put')
    const url = new URL(vm.iUrl, 'http://localhost')
    assert.equal(url.pathname, '/api/v1/assets/databases/source-id/')
    assert.equal(url.searchParams.get('platform'), '42')
    assert.equal(url.searchParams.has('clone_from'), false)
  }
})

test('creation inside an asset detail context does not inherit its update ID', () => {
  const vm = form('create')
  assert.equal(vm.method, 'post')
  assert.equal(vm.iUrl, '/api/v1/assets/databases/?platform=42')
})

const assetPath = 'views/assets/Asset/AssetCreateUpdate'
const assetComponent = await loadComponent(`${assetPath}/BaseAssetCreateUpdate`, {
  GenericCreateUpdatePage: {},
  normalizeExtraAddressType,
  encryptPassword: (secret) => (secret ? 'encrypted' : ''),
  _: lodash
})

function assetConfig(vm) {
  return assetComponent.data.call({ ...vm, $t: (key) => key }).defaultConfig
}

test('asset clones recreate following accounts from templates and copy other accounts by ID', async () => {
  const vm = form('clone')
  const following = {
    id: 'source-account',
    name: 'admin',
    username: 'admin',
    privileged: true,
    secret_type: { value: 'password', label: 'Password' },
    source: { value: 'template', label: 'Template' },
    source_id: 'template-id',
    follow_template: true,
    su_from: { id: 'source-login' }
  }
  const detached = {
    ...following,
    id: 'detached',
    name: 'operator',
    username: 'operator',
    follow_template: false
  }
  const local = { id: 'source-login', username: 'login', source: 'local', follow_template: false }
  const accounts = [following, detached, local]
  vm.$axios = {
    get: async () => ({ name: 'host', accounts }),
    post: async (url, values) => values
  }

  const { afterGetFormValue, performSubmit } = assetConfig(vm)
  const cloned = afterGetFormValue(await vm.getFormValue())
  const fromTemplate = {
    template: 'template-id',
    follow_template: true,
    name: 'admin',
    username: 'admin',
    privileged: true,
    secret_type: 'password'
  }
  assert.deepEqual(cloned.accounts, [fromTemplate, detached, local])
  const submitted = await performSubmit.call(vm, cloned)
  assert.deepEqual(submitted.accounts, [
    fromTemplate,
    { ...detached, secret: '' },
    { ...local, secret: '' }
  ])
})

test('asset creation and editing leave initial accounts unchanged', () => {
  const account = {
    id: 'account',
    source: 'template',
    source_id: 'template',
    follow_template: true
  }
  for (const action of ['create', 'update']) {
    const { afterGetFormValue } = assetConfig(form(action))
    assert.deepEqual(afterGetFormValue({ accounts: [{ ...account }] }).accounts, [account])
  }
})

test('removing a cloned account keeps same-username accounts with different credentials', async () => {
  const editor = await loadComponent(`${assetPath}/components/AssetAccounts`, {
    Drawer: {},
    AddAccountDialog: {},
    AccountTemplateDialog: {}
  })
  const following = { username: 'user', template: 'template', secret_type: 'password' }
  const local = { username: 'user', id: 'local', secret_type: { value: 'ssh_key' } }
  for (const [removed, kept] of [
    [following, local],
    [local, following]
  ]) {
    const vm = { accounts: [following, local] }
    editor.methods.removeAccount.call(vm, removed)
    assert.deepEqual(vm.accounts, [kept])
  }
})

test('asset forms round-trip multiple secondary addresses without changing the connection address', async () => {
  const vm = form('create', { id: '' })
  vm.$axios = { post: async (url, values) => values }
  const { afterGetFormValue, performSubmit } = assetConfig(vm)
  const ips = {
    '203.0.113.1': 'eip',
    '203.0.113.2': 'eip',
    '2001:db8::1': 'normal',
    'db.example.org': 'domain'
  }
  const values = afterGetFormValue({ address: 'internal.example.org', extra_addresses: ips })
  assert.deepEqual(values.extra_addresses, Object.entries(ips))
  const submitted = await performSubmit.call(vm, values)
  assert.equal(submitted.address, 'internal.example.org')
  assert.deepEqual(submitted.extra_addresses, ips)
  values.extra_addresses = []
  assert.deepEqual((await performSubmit.call(vm, values)).extra_addresses, {})
})

test('asset forms use normal for missing and unknown secondary address types', async () => {
  const vm = form('create', { id: '' })
  vm.$axios = { post: async (url, values) => values }
  const { afterGetFormValue, performSubmit } = assetConfig(vm)
  const values = afterGetFormValue({
    extra_addresses: { '192.0.2.1': null, '192.0.2.2': 'custom', '192.0.2.3': 'vip' }
  })
  assert.deepEqual(values.extra_addresses, [
    ['192.0.2.1', 'normal'],
    ['192.0.2.2', 'normal'],
    ['192.0.2.3', 'vip']
  ])
  values.extra_addresses.push(['192.0.2.4'], ['192.0.2.5', ''])
  assert.deepEqual((await performSubmit.call(vm, values)).extra_addresses, {
    '192.0.2.1': 'normal',
    '192.0.2.2': 'normal',
    '192.0.2.3': 'vip',
    '192.0.2.4': 'normal',
    '192.0.2.5': 'normal'
  })
})

test('secondary addresses compare IPs and hostnames without accepting URLs or ports', () => {
  for (const address of [
    '10.0.0.1',
    '2001:db8::1',
    'db.internal',
    'server_01',
    '服务器.example.org'
  ]) {
    assert.ok(getAssetAddressKey(address), address)
  }
  assert.equal(getAssetAddressKey('DB.Example.org'), getAssetAddressKey('db.example.org'))
  assert.equal(getAssetAddressKey('2001:0DB8::1'), getAssetAddressKey('2001:db8::1'))
  for (const value of [
    null,
    undefined,
    123,
    {},
    '',
    'bad..org',
    '-db.org',
    'db.org.',
    '999.1.2.3',
    'a'.repeat(64),
    'db.org:22',
    'https://db.org',
    'db.org/path',
    'fe80::1%en0'
  ]) {
    assert.equal(getAssetAddressKey(value), null, value)
  }
})

test('editing and removing an extra address preserves neighboring rows and revalidates', async () => {
  const source = await readFile(
    new URL('../src/views/assets/Asset/AssetCreateUpdate/components/ExtraAddresses.vue', import.meta.url),
    'utf8'
  )
  const script = parse(source).descriptor.scriptSetup.content.replace(/^import .*$/gm, '')
  const props = { modelValue: [['first', 'normal'], ['mid', 'vip'], ['last', 'eip']] }
  const validations = []
  const { rowKey, replace } = new Function(
    'defineOptions', 'defineProps', 'defineEmits', 'useFormItem', 'nextTick',
    script + '\nreturn { rowKey, replace }'
  )(
    () => {},
    () => props,
    () => (event, rows) => {
      assert.equal(event, 'update:modelValue')
      props.modelValue = rows
    },
    () => ({ formItem: { validate: (trigger) => validations.push(trigger) } }),
    (fn) => Promise.resolve().then(fn)
  )
  const keys = [0, 1, 2].map(rowKey)
  replace(1, ['', 'vip'])
  assert.equal(rowKey(1), keys[1])
  replace(1)
  await Promise.resolve()
  assert.deepEqual([rowKey(0), rowKey(1)], [keys[0], keys[2]])
  assert.notEqual(rowKey(2), keys[2])
  assert.deepEqual(props.modelValue, [['first', 'normal'], ['last', 'eip']])
  assert.deepEqual(validations, ['blur'])
})
