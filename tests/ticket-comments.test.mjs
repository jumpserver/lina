import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { parse } from '@vue/compiler-sfc'

const source = await readFile(
  new URL('../src/views/tickets/components/Comments.vue', import.meta.url),
  'utf8'
)
const script = parse(source)
  .descriptor.script.content.replace(/^import .*$/gm, '')
  .replace('export default', 'return')
const panel = new Function('IBox', 'MarkDown', 'useDateTime', 'getAssetUrl', script)(
  {},
  {},
  () => ({}),
  () => ''
)

function setup(t, ticket, hasPermission = true, route = 'AssetsTicketDetail') {
  const vm = {
    ...panel.data(),
    ...panel.methods,
    object: { id: 'ticket', applicant: { id: 'someone' }, ...ticket },
    $store: { state: { users: { profile: { id: 'me' } } } },
    $hasPerm: (permission) => hasPermission && permission === 'tickets.view_ticket',
    $route: { name: route },
    $axios: { get: t.mock.fn(async () => []), post: t.mock.fn(async () => ({})) },
    $message: { error: t.mock.fn() }
  }
  for (const [key, get] of Object.entries(panel.computed)) Object.defineProperty(vm, key, { get })
  vm.form.comments = 'reply'
  return vm
}

test('viewing ticket details alone does not request comments or allow replies', async (t) => {
  const otherTask = { workflow_instance: 'flow', process_map: [{ assignees: ['admin'] }] }
  for (const vm of [
    setup(t, otherTask),
    setup(t, { applicant: 'me' }, false),
    setup(t, { process_map: [{ assignees: ['me'] }] })
  ]) {
    assert.equal(vm.canRead, false)
    panel.watch.canRead.handler.call(vm, vm.canRead)
    await vm.handleComment()
    assert.equal(vm.$axios.get.mock.callCount(), 0)
    assert.equal(vm.$axios.post.mock.callCount(), 0)
  }
})

test('applicants and current or past workflow assignees can reply on an open ticket', async (t) => {
  for (const ticket of [
    { applicant: { id: 'me' } },
    { my_tasks: ['task'] },
    { workflow_instance: 'flow', process_map: [{ assignees: ['me'] }], my_tasks: [] }
  ]) {
    const vm = setup(t, ticket)
    await vm.handleComment()
    const url = '/api/v1/tickets/comments/?ticket_id=ticket'
    assert.deepEqual(vm.$axios.post.mock.calls[0].arguments, [
      url,
      { body: 'reply', ticket: 'ticket' }
    ])
    assert.deepEqual(vm.$axios.get.mock.calls[0].arguments, [url])
  }
})

test('CC, audit views and closed tickets preserve read-only comment access', async (t) => {
  for (const vm of [
    setup(t, { cc_users: [{ id: 'me' }] }),
    setup(t, { applicant: 'me' }, true, 'AuditTicketList'),
    setup(t, { applicant: 'me', status: { value: 'closed' } })
  ]) {
    panel.watch.canRead.handler.call(vm, vm.canRead)
    await vm.handleComment()
    assert.equal(vm.$axios.get.mock.callCount(), 1)
    assert.equal(vm.$axios.post.mock.callCount(), 0)
  }
})

test('HTTP failures already reported by Axios do not send error objects to the UI', async (t) => {
  const vm = setup(t, { applicant: 'me' })
  vm.$axios.get = vm.$axios.post = async () => {
    throw Object.assign(new Error('Forbidden'), { response: { status: 403 } })
  }
  await vm.getComment()
  await vm.handleComment()
  assert.equal(vm.$message.error.mock.callCount(), 0)
  assert.equal(vm.form.comments, 'reply')
  assert.equal(vm.loading, false)
})
