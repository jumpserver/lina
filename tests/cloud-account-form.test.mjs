import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import { formatCloudSyncException } from '../src/views/assets/Cloud/syncStatus.js'
import { createRouter, createMemoryHistory } from 'vue-router'
import deepmerge from 'deepmerge'
import _ from 'lodash'

async function load(path, dependencies) {
  const source = await readFile(new URL(`../src/${path}`, import.meta.url), 'utf8')
  const script = parse(source).descriptor.script.content
    .replace(/^import[\s\S]*?from ['"][^'"]+['"]\s*$/gm, '')
    .replace('export default', 'return')
  return new Function(...Object.keys(dependencies), script)(...Object.values(dependencies))
}
const form = await load('layout/components/GenericCreateUpdateForm/index.vue', {
  AutoDataForm: {}, deepmerge, _
})
const providerSource = await readFile(new URL('../src/views/assets/Cloud/const.js', import.meta.url), 'utf8')
const providers = new Function(
  'i18n', 'getAssetUrl', 'encryptPassword',
  providerSource.replace(/^import .*$/gm, '').replace(/^export /gm, '') +
    '\nreturn { ACCOUNT_PROVIDER_ATTRS_MAP, encryptAttrsField }'
)({ t: key => key }, path => path, value => 'encrypted-' + value)
const panel = await load('views/assets/Cloud/Account/components/AuthPanel.vue', {
  GenericCreateUpdateForm: {}, UploadKey: {}, RegionPanel: {},
  ...providers, RequiredChange: {}, specialEmojiCheck: {}
})

const list = await load('views/assets/Cloud/Account/AccountList.vue', {
  SmallCard: {}, SyncDialog: {}, CreateDialog: {}, UpdateDialog: {},
  formatCloudSyncException, formatDuration: () => '', toSafeLocalDateStr: () => ''
})

test('leaving the cached cloud account list closes discovery until explicitly reopened', () => {
  const vm = { ...list.methods, startHealthRefresh() {}, refreshHealth() {} }
  vm.handleOnlineExecute({ id: 'first' })
  assert.equal(vm.onlineSyncVisible, true)

  list.deactivated.call(vm)
  assert.equal(vm.onlineSyncVisible, false)
  list.activated.call(vm)
  assert.equal(vm.onlineSyncVisible, false)

  vm.handleOnlineExecute({ id: 'second' })
  assert.equal(vm.onlineSyncVisible, true)
  assert.equal(vm.object.id, 'second')
})

test('leaving discovery during a handshake or recovery ignores late failures', async () => {
  class Socket {
    static CLOSING = 2
    readyState = 0
    close() { this.readyState = Socket.CLOSING }
  }
  const asset = await load('views/assets/Cloud/Account/components/AssetPanel.vue', {
    ImportTable: {}, createWsUrl: () => '', WebSocket: Socket
  })
  const errors = []
  const vm = {
    ...asset.methods, visible: true, object: { task: { id: 'task' } }, $refs: {},
    $t: key => key, $tc: key => key, $message: { error: message => errors.push(message) }
  }
  Object.assign(vm, asset.data.call(vm))
  vm.enableWS()
  const socket = vm.ws
  socket.onerror()
  assert.equal(errors.pop(), 'ConnectWebSocketError')
  asset.beforeUnmount.call(vm)
  assert.equal(socket.readyState, Socket.CLOSING)
  assert.equal(vm.ws, null)
  socket.onerror?.()
  assert.deepEqual(errors, [])

  Object.assign(vm, asset.data.call(vm), {
    executionId: 'scan', $axios: { get: () => Promise.reject({ response: { status: 404 } }) }
  })
  const pending = vm.recoverExecutionStatus()
  asset.beforeUnmount.call(vm)
  await pending
  assert.deepEqual(errors, [])

  Object.assign(vm, asset.data.call(vm), { executionId: 'retry' })
  await vm.recoverExecutionStatus()
  assert.deepEqual(errors, ['ExecutionStatusRecoveryFailed'])
})

test('cloud account indicators distinguish skipped tags from failed syncs', () => {
  const vm = {
    ...list.methods, $route: { query: {} }, $hasPerm: () => true, $t: key => key, $tc: key => key
  }
  const { getInfos } = list.data.call(vm).table.subComponentProps
  const fields = sync_status => getInfos({ task: {}, sync_status })
  const warning = fields({ health: 'degraded', status: 1, summary: { skipped_tags: 5 } })
  const failed = fields({ health: 'unhealthy', status: 0, primary_exception: { message: 'Failed' } })
  assert.equal(warning[0].content, 'Degraded · Success')
  assert.equal(warning[0].dotColor, 'var(--el-color-warning)')
  assert.equal(warning.at(-1).icon, 'status-warning')
  assert.equal(failed[0].dotColor, 'var(--el-color-danger)')
  assert.equal(failed.at(-1).icon, 'status-failure')
  assert.equal(fields({ health: 'healthy', status: 1 }).at(-1).tooltip, '')
  assert.equal(fields({ health: 'unknown', status: null })[0].dotColor, undefined)
})

function accountForm(provider, category, object = {}) {
  const vm = { provider, object, $route: { query: { category } }, $t: key => key, $tc: key => key }
  Object.assign(vm, panel.data.call(vm))
  return vm.settings
}

const tagMeta = { attrs: { children: { sync_cloud_tags: { label: 'Sync cloud tags' } } } }
const tagProviders = [
  'aliyun', 'qcloud', 'qcloud_lighthouse', 'aws_china', 'aws_international',
  'azure', 'azure_international', 'volcengine'
]

for (const provider of tagProviders) {
  test(`${provider} host accounts offer optional tag sync outside the credentials`, () => {
    const settings = accountForm(provider, 'host')
    assert.equal(settings.getUrl(), `/api/v1/xpack/cloud/accounts/?provider=${provider}&category=host`)
    assert.equal(settings.submitMethod, 'post')
    assert.equal(settings.afterGetFormValue({}).sync_cloud_tags, false)
    settings.afterGetRemoteMeta(tagMeta)
    assert.deepEqual(settings.fields.find(([group]) => group === 'Other')[1], ['regions', 'sync_cloud_tags'])
    assert.ok(!settings.fieldsMeta.attrs.fields.includes('sync_cloud_tags'))
    assert.equal(settings.fieldsMeta.sync_cloud_tags.label, 'Sync cloud tags')
    assert.equal(settings.fieldsMeta.sync_cloud_tags.component, 'el-switch')
    assert.equal(settings.fieldsMeta.sync_cloud_tags.hidden(), false)
    assert.equal(settings.cleanFormValue({ attrs: {} }).attrs.sync_cloud_tags, false)
    const secret = provider.startsWith('azure') ? 'client_secret' : 'access_key_secret'
    const submitted = settings.cleanFormValue({ attrs: { [secret]: 'example' }, sync_cloud_tags: true })
    assert.ok(!Object.hasOwn(submitted, 'sync_cloud_tags'))
    assert.deepEqual(submitted.attrs, {
      [secret]: 'encrypted-example', sync_cloud_tags: true
    })
  })

  test(`${provider} account edits load the saved setting and send false when unchecked`, async () => {
    const saved = { id: 'account', category: { value: 'host' }, attrs: { sync_cloud_tags: true } }
    const settings = accountForm(provider, undefined, saved)
    const context = {
      ...form.methods, ...settings, method: settings.submitMethod, iUrl: settings.getUrl(),
      needGetObjectDetail: null, getObjectDetail: async () => saved, $emit() {}
    }
    const values = settings.afterGetFormValue(await context.getFormValue())
    settings.afterGetRemoteMeta(tagMeta)
    assert.equal(context.method, 'put')
    assert.equal(context.iUrl, `/api/v1/xpack/cloud/accounts/account/?provider=${provider}&category=host`)
    assert.equal(values.sync_cloud_tags, true)
    values.sync_cloud_tags = false
    assert.equal(settings.cleanFormValue(values).attrs.sync_cloud_tags, false)
    assert.equal(saved.attrs.sync_cloud_tags, true)
  })
}

test('accounts without writable host tag metadata hide and omit the switch on create and edit', () => {
  for (const [provider, category, meta] of [
    ['aliyun', 'database', tagMeta],
    ['qcloud', 'database', tagMeta],
    ['qcloud', 'host', { attrs: { children: {} } }],
    ['huaweicloud', 'host', {}],
    ['azure', 'host', { attrs: { children: { sync_cloud_tags: { label: 'Tags', read_only: true } } } }]
  ]) {
    for (const editing of [false, true]) {
      const object = editing ? { id: 'account', category } : {}
      const settings = accountForm(provider, editing ? undefined : category, object)
      assert.ok(settings.getUrl().endsWith(`?provider=${provider}&category=${category}`))
      settings.afterGetRemoteMeta(meta)
      assert.equal(settings.fieldsMeta.sync_cloud_tags.hidden(), true)
      assert.ok(!settings.fieldsMeta.attrs.fields.includes('sync_cloud_tags'))
      const values = settings.cleanFormValue({ attrs: { sync_cloud_tags: true }, sync_cloud_tags: true })
      assert.equal(values.category, category)
      assert.ok(!Object.hasOwn(values.attrs, 'sync_cloud_tags'))
      assert.ok(!Object.hasOwn(values, 'sync_cloud_tags'))
    }
  }
})

for (const category of ['database', 'host']) {
  for (const method of ['put', 'post']) {
    test(`${category} account ${method} preserves list context and completes its local flow`, async t => {
      t.mock.timers.enable({ apis: ['setTimeout'] })
      const router = createRouter({
        history: createMemoryHistory(),
        routes: [{ path: '/console/assets/cloud', name: 'CloudAccountList', component: {} }]
      })
      await router.push({ name: 'CloudAccountList', query: { category, search: 'cloud-account', order: 'name' } })
      const before = router.currentRoute.value.fullPath
      const navigation = t.mock.method(router, 'push')
      const events = []
      const messages = []
      const saved = { id: 'account-id', name: 'cloud-account', category }
      const vm = {
        $t: key => key, $tc: key => key, $route: router.currentRoute.value,
        provider: 'qcloud', object: method === 'put' ? saved : {},
        submitType: method === 'put' ? 'update' : 'manual',
        $emit: (...args) => events.push(args)
      }
      const { settings } = panel.data.call(vm)
      const context = {
        ...form.methods, ...settings, method, drawer: false, $route: vm.$route, $router: router,
        getNextRoute: () => ({ name: 'CloudAccountList' }),
        onPerformSuccess: settings.onPerformSuccess || form.props.onPerformSuccess.default,
        $emit: (event, value) => {
          if (event === 'submitSuccess') panel.methods.handleSubmitSuccess.call(vm, value)
        },
        emitPerformSuccessMsg: (...args) => messages.push(args),
        performSubmit: async values => {
          assert.equal(values.category, category)
          return saved
        },
        onPerformError: error => { throw error }
      }
      await form.methods.defaultOnSubmit.call(context, settings.cleanFormValue.call(context, {
        name: saved.name, attrs: {}
      }), 'form', false)
      t.mock.timers.tick(500)
      await Promise.resolve()
      await Promise.resolve()
      assert.equal(navigation.mock.callCount(), 0)
      assert.equal(router.currentRoute.value.fullPath, before)
      assert.deepEqual(messages, [[method, saved, false]])
      assert.deepEqual(events, method === 'put'
        ? [['submitSuccess'], ['update:visible', false]]
        : [['update:object', saved], ['update:active', 2]])
    })
  }
}
