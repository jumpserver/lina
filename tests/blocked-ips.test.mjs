import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { compileFunction } from 'node:vm'
import { parse } from '@vue/compiler-sfc'

const source = await readFile(
  new URL('../src/components/Apps/BlockedIPs/index.vue', import.meta.url),
  'utf8'
)
const script = parse(source)
  .descriptor.script.content.replace(/^import .*$/gm, '')
  .replace('export default', 'return')
const component = compileFunction(script, ['SettingsListDialog'])({})

function setup(axios) {
  const vm = {
    ...component.data.call({}),
    ...component.methods,
    $axios: axios,
    $message: { success() {} },
    $tc: (key) => key
  }
  Object.defineProperty(vm, 'hasPendingUnlocks', {
    get: () => component.computed.hasPendingUnlocks.call(vm)
  })
  return vm
}

test('unlock removes only the confirmed IP without reloading the list', async () => {
  const row = { ip: '192.0.2.1' }
  const remaining = { ip: '192.0.2.2' }
  const calls = []
  const vm = setup({
    get: assert.fail,
    post: async (url, data) => calls.push([url, data])
  })
  const messages = []
  vm.$message.success = (message) => messages.push(message)
  vm.lockedIPs = [row, remaining]
  await vm.unlockIPs([row.ip])
  assert.deepEqual(calls, [
    ['/api/v1/settings/security/unlock-ip/', { ips: [row.ip] }]
  ])
  assert.deepEqual(vm.lockedIPs, [remaining])
  assert.deepEqual(messages, ['UpdateSuccessMsg'])
  assert.deepEqual(vm.pendingIds, [])
})

test('an older refresh cannot restore an IP removed after the latest refresh', async () => {
  const stale = Promise.withResolvers()
  const row = { ip: '192.0.2.1' }
  const remaining = { ip: '192.0.2.2' }
  const calls = []
  const vm = setup({
    get: async (url) => {
      calls.push(url)
      return calls.length === 1 ? stale.promise : { results: [row, remaining] }
    },
    post: async (url, data) => calls.push([url, data])
  })
  const firstLoad = vm.getLockedIp()
  await vm.getLockedIp()
  await vm.unlockIPs([row.ip])
  stale.resolve({ results: [row] })
  await firstLoad
  assert.deepEqual(calls, [
    '/api/v1/settings/security/block-ip/',
    '/api/v1/settings/security/block-ip/',
    ['/api/v1/settings/security/unlock-ip/', { ips: [row.ip] }]
  ])
  assert.deepEqual(vm.lockedIPs, [remaining])
})

test('unlock waits until the active refresh has completed', async () => {
  const refresh = Promise.withResolvers()
  const row = { ip: '192.0.2.1' }
  const vm = setup({ get: () => refresh.promise, post: assert.fail })
  vm.lockedIPs = [row]
  const loading = vm.getLockedIp()
  await vm.unlockIPs([row.ip])
  assert.deepEqual(vm.lockedIPs, [row])
  refresh.resolve({ results: [row] })
  await loading
  assert.equal(vm.loadingIPs, false)
})

test('failed unlock keeps the current list and does not report success', async () => {
  const row = { ip: '192.0.2.1' }
  const vm = setup({
    post: async () => {
      throw new Error('denied')
    }
  })
  vm.lockedIPs = [row]
  vm.$message.success = assert.fail
  await assert.rejects(vm.unlockIPs([row.ip]), /denied/)
  assert.deepEqual(vm.lockedIPs, [row])
})
