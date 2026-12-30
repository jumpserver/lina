import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { compileFunction } from 'node:vm'
import { parse } from '@vue/compiler-sfc'
import { rowRequest } from '../src/utils/jms/opsWorkspace.js'

const file = new URL('../src/views/ops/Job/EditPresence.vue', import.meta.url)
const script = parse(await readFile(file, 'utf8'))
  .descriptor.script.content.replace(/^import .*$/gm, '')
  .replace('export default', 'return')

function editor(post, env = crypto) {
  const page = new EventTarget()
  const component = compileFunction(script, ['window', 'crypto', 'rowRequest'])(
    page,
    env,
    rowRequest
  )
  const vm = {
    ...component.data(),
    jobId: 'job',
    workspaceId: 'team',
    $store: { getters: { currentUser: { id: 'me' } } },
    $axios: { post },
    $t: (key, params) => (params ? key + ' ' + params.names : key)
  }
  for (const [name, method] of Object.entries(component.methods)) vm[name] = method.bind(vm)
  Object.defineProperty(vm, 'notice', { get: component.computed.notice })
  component.mounted.call(vm)
  component.activated.call(vm)
  return { vm, page, close: () => component.beforeUnmount.call(vm) }
}

test('editing sessions are unique, scoped to the job and show other windows after refresh', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const calls = []
  const me = { id: 'me', name: 'Alice' }
  const other = { id: 'other', name: 'Bob' }
  let editors = [me]
  async function post(url, body, config) {
    calls.push({ url, body, config })
    return { editors }
  }
  const first = editor(post)
  const second = editor(post, { getRandomValues: crypto.getRandomValues.bind(crypto) })
  await setImmediate()
  assert.equal(calls.length, 2)
  assert.equal(calls[0].url, '/api/v1/ops/job-templates/job/edit-presence/')
  assert.equal(calls[0].config.headers['X-JMS-WORKSPACE'], 'team')
  assert.notEqual(first.vm.session, second.vm.session)
  assert.match(second.vm.session, /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/)
  assert.equal(first.vm.notice, 'OpsJobConsole.EditingAnotherTab')
  second.close()
  assert.deepEqual(calls[2].body, { ...calls[1].body, leaving: true })
  editors = [me, other, other]
  t.mock.timers.tick(30000)
  await setImmediate()
  assert.equal(calls.length, 4)
  assert.deepEqual(calls[3].body, calls[0].body)
  assert.equal(first.vm.notice, 'OpsJobConsole.EditingOthers Bob')
  first.close()
  t.mock.timers.tick(90000)
  assert.equal(calls.length, 5)
})

test('leaving during a heartbeat cannot restore stale editors or restart a closed session', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const calls = []
  const pending = Promise.withResolvers()
  const { vm, page, close } = editor(async (_, body, config) => {
    calls.push({ body, config })
    if (calls.length === 1) return pending.promise
    if (calls.length === 3) throw new Error('offline')
    return { editors: [{ id: 'me' }] }
  })
  page.dispatchEvent(new Event('pagehide'))
  assert.equal(calls[1].config.fetchOptions.keepalive, true)
  page.dispatchEvent(new Event('pageshow'))
  assert.notEqual(calls[0].body.session_id, calls[2].body.session_id)
  assert.equal(calls[2].config.disableFlashErrorMsg, true)
  pending.resolve({ editors: [{ id: 'other', name: 'Bob' }] })
  await setImmediate()
  assert.equal(vm.notice, '')
  assert.deepEqual(calls.at(-1).body, { ...calls[0].body, leaving: true })
  t.mock.timers.tick(30000)
  await setImmediate()
  assert.equal(vm.notice, 'OpsJobConsole.EditingAnotherTab')
  close()
  page.dispatchEvent(new Event('pageshow'))
  assert.equal(vm.session, null)
})
