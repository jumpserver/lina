import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { parse } from '@vue/compiler-sfc'

const source = await readFile(
  new URL('../src/views/tickets/components/WorkflowPanel.vue', import.meta.url),
  'utf8'
)
const code = parse(source)
  .descriptor.script.content.replace(/^import .*$/gm, '')
  .replace('export default', 'return')
const events = []
const eventBus = { emit: (...args) => events.push(args) }
const component = new Function(
  'IBox',
  'Dialog',
  'WorkflowMemberSelect',
  'CcUsers',
  'TicketValueList',
  'TicketReapplyButton',
  'useDateTime',
  'stateLabels',
  'nodeLabels',
  'eventBus',
  code
)({}, {}, {}, {}, {}, {}, () => ({}), {}, {}, eventBus)
function setup(post = async () => {}) {
  const calls = []
  events.length = 0
  const vm = {
    ...component.data(),
    workflowKey: 'org:ticket:workflow',
    myTask: { id: 'task' },
    canWithdraw: true,
    instance: { id: 'workflow' },
    requestConfig: { params: { oid: 'org' } },
    $axios: { post },
    $route: { path: '/tickets/assigned-tickets' },
    $t: (key) => key,
    $message: { success() {} },
    load: async () => calls.push('reload-detail')
  }
  return { vm, calls }
}
for (const operation of ['approve', 'reject', 'cancel', 'transfer', 'add-approver']) {
  test(`${operation} refreshes its owning list without closing the detail`, async () => {
    const { vm, calls } = setup()
    vm.target = 'next-reviewer'
    vm.reassignTaskId = 'task'
    if (operation === 'cancel') component.methods.openWithdraw.call(vm)
    await component.methods.decide.call(vm, operation)
    assert.deepEqual(events, [['drawer-resource-change', { path: '/tickets/assigned-tickets' }]])
    assert.deepEqual(calls, ['reload-detail'])
  })
}
test('withdrawal needs confirmation and uses only the separate withdrawal reason', async () => {
  const requests = []
  const { vm } = setup(async (...args) => requests.push(args))
  vm.comment = 'review draft'
  const { openWithdraw, decide } = component.methods
  await decide.call(vm, 'cancel')
  openWithdraw.call(vm)
  assert.equal(vm.withdrawVisible, true)
  assert.equal(requests.length, 0)
  vm.withdrawReason = 'old reason'
  vm.withdrawVisible = false
  openWithdraw.call(vm)
  assert.equal(vm.withdrawReason, '')
  vm.withdrawReason = 'wrong account'
  await Promise.all([decide.call(vm, 'cancel'), decide.call(vm, 'cancel')])
  assert.deepEqual(requests, [
    [
      '/api/v1/tickets/workflow-instances/workflow/cancel/',
      { comment: 'wrong account' },
      vm.requestConfig
    ]
  ])
  assert.equal(vm.withdrawVisible, false)
})

test('a changed workflow or expired deadline prevents a stale withdrawal', async () => {
  for (const change of [
    { canWithdraw: false },
    { deadlinePassed: true },
    { savingRequest: true }
  ]) {
    let count = 0
    const { vm } = setup(async () => count++)
    component.methods.openWithdraw.call(vm)
    Object.assign(vm, change)
    await component.methods.decide.call(vm, 'cancel')
    assert.equal(count, 0)
  }
})

test('failed or outdated decisions do not refresh another ticket list', async () => {
  const failed = setup(async () => {
    throw new Error('offline')
  })
  await component.methods.decide.call(failed.vm, 'approve')
  assert.deepEqual(failed.calls, [])
  assert.deepEqual(events, [])
  const stale = setup(async () => {
    stale.vm.workflowKey = 'other:ticket:workflow'
  })
  await component.methods.decide.call(stale.vm, 'approve')
  assert.deepEqual(stale.calls, [])
  assert.deepEqual(events, [])
})
