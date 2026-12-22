import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { parse } from '@vue/compiler-sfc'
import { compile } from '@vue/compiler-dom'
import * as Vue from 'vue'
import { renderToString } from '@vue/server-renderer'
import { ElButton, ElInput, ID_INJECTION_KEY } from 'element-plus'

async function component(name, globals = {}) {
  const source = await readFile(
    new URL(`../src/views/tickets/components/${name}.vue`, import.meta.url),
    'utf8'
  )
  const script = parse(source)
    .descriptor.script.content.replace(/^import .*$/gm, '')
    .replace('export default', 'return')
  // eslint-disable-next-line no-new-func -- Execute the local SFC script in this isolated test harness.
  return new Function(...Object.keys(globals), script)(...Object.values(globals))
}
function bindMethods(component, vm) {
  for (const [name, method] of Object.entries(component.methods)) vm[name] = method.bind(vm)
  return vm
}

async function workflowPanel() {
  return component('WorkflowPanel', {
    IBox: {},
    Dialog: {},
    WorkflowMemberSelect: {},
    CcUsers: {},
    TicketValueList: {},
    TicketReapplyButton: {},
    useDateTime: () => ({}),
    eventBus: { emit() {} },
    stateLabels: {},
    nodeLabels: {}
  })
}

test('member search ignores stale responses, paginates, retries and clears the previous target', async () => {
  const picker = await component('WorkflowMemberSelect')
  const requests = []
  const vm = bindMethods(picker, {
    ...picker.data(),
    url: '/candidates/?oid=org-1',
    modelValue: 'previous',
    $emit(event, value) {
      this.modelValue = value
    },
    $axios: {
      get(url, config) {
        return new Promise((resolve, reject) => requests.push({ url, config, resolve, reject }))
      }
    }
  })
  const old = vm.reset()
  assert.equal(vm.modelValue, null)
  vm.search = 'alice'
  const current = vm.reset()
  requests[0].resolve({ results: [{ id: 'old' }], next: null })
  await old
  assert.deepEqual(vm.members, [])
  assert.equal(vm.loading, true)
  requests[1].resolve({ results: [{ id: 'one' }], next: '/next/' })
  await current
  assert.equal(vm.hasMore, true)
  assert.deepEqual(requests[1].config.params, { search: 'alice', offset: 0, limit: 20 })
  const more = vm.load()
  requests[2].reject(new Error('offline'))
  await more
  assert.equal(vm.error, true)
  assert.deepEqual(vm.members, [{ id: 'one' }])
  const retry = vm.load()
  assert.equal(requests[3].config.params.offset, 1)
  requests[3].resolve({ results: [{ id: 'two' }], next: null })
  await retry
  assert.deepEqual(vm.members, [{ id: 'one' }, { id: 'two' }])
  assert.equal(vm.error, false)
  assert.equal(vm.hasMore, false)
  const last = vm.reset()
  picker.beforeUnmount.call(vm)
  requests[4].resolve({ results: [{ id: 'disposed' }], next: null })
  await last
  assert.deepEqual(vm.members, [])
})

test('reselecting a member clears the old target and respects the submitting state', async () => {
  const picker = await component('WorkflowMemberSelect')
  const vm = bindMethods(picker, {
    ...picker.data(),
    modelValue: 'previous',
    disabled: true,
    $refs: {},
    $nextTick: (callback) => callback(),
    $emit(event, value) {
      this.modelValue = value
    }
  })
  vm.choose()
  assert.equal(vm.choosing, false)
  assert.equal(vm.modelValue, 'previous')
  vm.select('another')
  assert.equal(vm.modelValue, 'previous')

  vm.disabled = false
  vm.choose()
  assert.equal(vm.choosing, true)
  assert.equal(vm.modelValue, null)
  vm.select('another')
  assert.equal(vm.choosing, false)
  assert.equal(vm.modelValue, 'another')
})

test('reassignment validates the current task, submits once and preserves failed drafts', async () => {
  const panel = await workflowPanel()
  const requests = []
  const vm = bindMethods(panel, {
    ...panel.data(),
    myTask: { id: 'task' },
    object: { id: 'ticket', org_id: 'org' },
    $route: { path: '/tickets/tickets/ticket' },
    requestConfig: { params: { oid: 'org' } },
    $axios: {
      async post(...args) {
        requests.push(args)
      },
      async get() {
        return { id: 'ticket' }
      }
    },
    $message: { success() {} },
    $route: { path: '/tickets/assigned-tickets' },
    $t: (key) => key
  })
  vm.load = async () => {}
  vm.myTask = null
  vm.openReassign('transfer')
  assert.equal(vm.reassignVisible, false)
  vm.myTask = { id: 'task' }
  vm.busy = true
  vm.openReassign('transfer')
  assert.equal(vm.reassignVisible, false)
  vm.busy = false
  vm.comment = 'original note'
  vm.openReassign('transfer')
  assert.equal(vm.reassignComment, 'original note')
  vm.reassignComment = 'Transfer to database specialist'
  assert.equal(vm.comment, 'original note')
  await vm.decide('transfer')
  assert.equal(requests.length, 0, 'a recipient is required')
  vm.target = 'member'
  vm.myTask = null
  await vm.decide('transfer')
  assert.equal(requests.length, 0, 'the original task must still exist')
  vm.myTask = { id: 'next-task' }
  await vm.decide('transfer')
  assert.equal(requests.length, 0, 'a new task must not inherit an open reassignment')
  assert.equal(vm.reassignComment, 'Transfer to database specialist')
  vm.myTask = { id: 'task' }
  await vm.decide('transfer')
  assert.equal(requests[0][0], '/api/v1/tickets/approval-tasks/task/transfer/')
  assert.deepEqual(requests[0][1], { comment: 'Transfer to database specialist', target: 'member' })
  assert.deepEqual(requests[0][2], { params: { oid: 'org' } })
  assert.equal(vm.reassignVisible, false)
  vm.openReassign('add-approver')
  vm.target = 'another'
  vm.reassignComment = 'Please verify permissions'
  await vm.decide('add-approver')
  assert.deepEqual(requests[1][1], { comment: 'Please verify permissions', target: 'another' })
  vm.comment = 'Approved'
  vm.reassignComment = 'unused dialog draft'
  await vm.decide('approve')
  assert.deepEqual(requests[2][1], { comment: 'Approved' })

  vm.comment = 'approval draft'
  vm.openReassign('transfer')
  vm.target = 'member'
  vm.reassignComment = 'Keep this transfer explanation'
  let rejectRequest
  vm.$axios.post = (...args) => {
    requests.push(args)
    return new Promise((resolve, reject) => {
      rejectRequest = reject
    })
  }
  const pending = vm.decide('transfer')
  assert.equal(vm.busy, true)
  await vm.decide('transfer')
  assert.equal(requests.length, 4, 'repeated clicks must not submit again')
  rejectRequest(new Error('offline'))
  await pending
  assert.equal(vm.busy, false)
  assert.equal(vm.reassignVisible, true)
  assert.equal(vm.target, 'member')
  assert.equal(vm.reassignComment, 'Keep this transfer explanation')
  assert.equal(vm.comment, 'approval draft')
})

test('workflow refreshes and submitted decisions cannot overwrite a newer ticket context', async () => {
  const panel = await workflowPanel()
  const requests = []
  const vm = bindMethods(panel, {
    ...panel.data(),
    myTask: { id: 'task' },
    object: { id: 'ticket-a', org_id: 'org-a', workflow_instance: 'workflow-a' },
    $axios: {
      get(url, config) {
        if (url.includes('/tickets/tickets/')) return Promise.resolve({ state: 'approved' })
        return new Promise((resolve) => requests.push({ url, config, resolve }))
      }
    },
    $message: {
      success() {
        assert.fail('An old decision must not announce success on a new ticket')
      }
    },
    $t: (key) => key
  })
  for (const key of ['workflowKey', 'requestConfig']) {
    Object.defineProperty(vm, key, { get: () => panel.computed[key].call(vm) })
  }
  try {
    const first = vm.load(true)
    const latest = vm.load(true)
    requests[1].resolve({ id: 'latest', state: 'approved' })
    await latest
    requests[0].resolve({ id: 'stale', state: 'approved' })
    await first
    assert.equal(vm.instance.id, 'latest')

    const outdated = vm.load(true)
    vm.comment = 'old approval draft'
    vm.reassignComment = 'old reassignment draft'
    vm.reassignVisible = true
    vm.target = 'old-member'
    vm.object = { id: 'ticket-b', org_id: 'org-b', workflow_instance: 'workflow-b' }
    panel.watch.workflowKey.handler.call(vm)
    assert.equal(vm.instance, null)
    assert.equal(vm.comment, '')
    assert.equal(vm.reassignComment, '')
    assert.equal(vm.reassignVisible, false)
    assert.equal(vm.target, null)
    requests[2].resolve({ id: 'wrong-context', state: 'approved' })
    await outdated
    assert.equal(vm.instance, null)
    assert.equal(requests[3].url, '/api/v1/tickets/workflow-instances/workflow-b/')
    assert.deepEqual(requests[3].config, { params: { oid: 'org-b' } })
    requests[3].resolve({ id: 'workflow-b', state: 'approved' })
    await new Promise(setImmediate)
    assert.equal(vm.instance.id, 'workflow-b')

    let finishDecision
    vm.$axios.post = () =>
      new Promise((resolve) => {
        finishDecision = resolve
      })
    vm.openReassign('transfer')
    vm.target = 'member-b'
    const pending = vm.decide('transfer')
    vm.object = { id: 'ticket-c', org_id: 'org-c', workflow_instance: 'workflow-c' }
    let refreshes = 0
    vm.load = async () => {
      refreshes++
    }
    panel.watch.workflowKey.handler.call(vm)
    vm.comment = 'new ticket draft'
    const expectedRefreshes = refreshes
    finishDecision()
    await pending
    assert.equal(refreshes, expectedRefreshes, 'an old POST must not refresh the new ticket')
    assert.equal(requests.length, 4, 'an old POST must not fetch or overwrite the new ticket')
    assert.equal(vm.object.id, 'ticket-c')
    assert.equal(vm.comment, 'new ticket draft')
  } finally {
    panel.beforeUnmount.call(vm)
  }
})

test('workflow polling stays unobtrusive while initial and manual loads show feedback', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const panel = await workflowPanel()
  const source = await readFile(
    new URL('../src/views/tickets/components/WorkflowPanel.vue', import.meta.url),
    'utf8'
  )
  const header = parse(source).descriptor.template.content.split('<template v-if="instance">')[0]
  const render = new Function(
    'Vue',
    compile(`${header}</IBox>`, { mode: 'function', prefixIdentifiers: true }).code
  )(Vue)
  const requests = []
  const vm = bindMethods(panel, {
    ...panel.data(),
    object: { id: 'ticket', org_id: 'org', workflow_instance: 'workflow' },
    comment: 'Unsent approval opinion',
    $axios: {
      get(url) {
        if (url.includes('/tickets/tickets/'))
          return Promise.resolve({ state: { value: 'pending' } })
        return new Promise((resolve, reject) => requests.push({ resolve, reject }))
      }
    }
  })
  for (const key of ['workflowKey', 'requestConfig']) {
    Object.defineProperty(vm, key, { get: () => panel.computed[key].call(vm) })
  }
  async function feedback(mask, spinner) {
    const app = Vue.createSSRApp({ render, setup: () => vm })
    app.config.globalProperties.$t = (key) => key
    app.component('IBox', {
      setup:
        (_, { slots }) =>
        () =>
          Vue.h('div', slots.header?.())
    })
    app.component('ElButton', ElButton)
    app.component('ElIcon', { render: () => Vue.h('span') })
    app.component('Refresh', { render: () => Vue.h('span') })
    app.directive('loading', { getSSRProps: ({ value }) => ({ 'data-loading': String(value) }) })
    app.provide(ID_INJECTION_KEY, { prefix: 100, current: 0 })
    const html = await renderToString(app)
    assert.match(html, new RegExp(`data-loading="${mask}"`))
    assert.equal(/is-loading/.test(html), spinner, html)
  }
  try {
    const first = vm.load()
    await feedback(true, false)
    requests[0].resolve({ id: 'workflow', state: 'running' })
    await first
    await feedback(false, false)

    t.mock.timers.tick(15000)
    assert.equal(requests.length, 2, 'automatic polling is retained')
    assert.equal(vm.loading, true)
    await vm.load()
    assert.equal(requests.length, 2, 'background requests cannot overlap')
    await feedback(false, false)
    assert.equal(vm.instance.id, 'workflow')
    assert.equal(vm.comment, 'Unsent approval opinion')
    requests[1].reject(new Error('offline'))
    await new Promise(setImmediate)
    assert.equal(vm.loading, false)

    const manual = vm.load(true)
    await feedback(false, true)
    requests[2].resolve({ id: 'workflow', state: 'running' })
    await manual
    await feedback(false, false)
    assert.equal(vm.comment, 'Unsent approval opinion')

    const leaving = vm.load(true)
    panel.deactivated.call(vm)
    assert.equal(vm.refreshing, false)
    requests[3].resolve({ id: 'stale', state: 'running' })
    await leaving
    assert.equal(vm.instance.id, 'workflow')
    t.mock.timers.tick(15000)
    assert.equal(requests.length, 4, 'inactive panels stop polling')
  } finally {
    panel.beforeUnmount.call(vm)
  }
})

test('polling refreshes approved access actions and other terminal ticket states', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const panel = await workflowPanel()
  for (const [name, type] of [
    ['TicketSecretAccess', 'view_secret'],
    ['TicketReplayAccess', 'download_replay']
  ]) {
    const access = await component(name, { IBox: {}, Dialog: {}, copy() {}, useDateTime() {} })
    const object = {
      id: 'ticket',
      org_id: 'org',
      workflow_instance: 'workflow',
      state: { value: 'pending' },
      status: { value: 'open' },
      result: { state: 'pending', actions: [] }
    }
    const accessVm = { ...access.data(), object }
    for (const [key, getter] of Object.entries(access.computed)) {
      Object.defineProperty(accessVm, key, { get: () => getter.call(accessVm) })
    }
    const requests = []
    let state = 'running'
    const vm = bindMethods(panel, {
      ...panel.data(),
      object,
      requestConfig: { params: { oid: 'org' } },
      $axios: {
        async get(url, config) {
          requests.push({ url, config })
          if (url.includes('/workflow-instances/')) return { id: 'workflow', state }
          return {
            state: {
              value: state === 'running' ? 'pending' : state === 'cancelled' ? 'closed' : state
            },
            status: { value: state === 'running' ? 'open' : 'closed' },
            result: {
              state:
                state === 'approved' ? 'available' : state === 'running' ? 'pending' : 'unapproved',
              actions:
                state === 'approved'
                  ? [
                      {
                        type,
                        account_id: 'account',
                        session_id: 'session',
                        expires_at: new Date(61000).toISOString()
                      }
                    ]
                  : []
            }
          }
        }
      }
    })
    try {
      assert.equal(accessVm.accessState, 'pending')
      await vm.load()
      await vm.load()
      assert.equal(
        requests.filter(({ url }) => url.includes('/tickets/tickets/')).length,
        1,
        'unchanged workflow polls do not repeatedly fetch ticket details'
      )
      state = 'approved'
      t.mock.timers.tick(15000)
      await new Promise(setImmediate)
      assert.equal(object.state.value, 'approved')
      assert.equal(object.status.value, 'closed')
      assert.equal(accessVm.accessState, 'available')
      if (type === 'download_replay')
        assert.match(accessVm.downloadUrl, /ticket\/actions\/download_replay/)
      else assert.equal(accessVm.activeActions[0].account_id, 'account')
      const completedRequests = requests.length
      t.mock.timers.tick(15000)
      await new Promise(setImmediate)
      assert.equal(requests.length, completedRequests, 'polling stops after details are refreshed')
      for (state of ['rejected', 'expired', 'cancelled', 'error']) {
        await vm.load()
        assert.equal(object.state.value, state === 'cancelled' ? 'closed' : state)
        assert.equal(accessVm.accessState, 'unapproved')
        assert.deepEqual(object.result.actions, [])
      }
      for (const { config } of requests) assert.deepEqual(config, { params: { oid: 'org' } })
    } finally {
      panel.beforeUnmount.call(vm)
    }
    t.mock.timers.setTime(1000)
  }
})

test('a failed terminal ticket refresh retries before stopping polling', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const panel = await workflowPanel()
  let attempts = 0
  const vm = bindMethods(panel, {
    ...panel.data(),
    object: {
      id: 'ticket',
      workflow_instance: 'workflow',
      state: 'pending',
      result: { actions: [] }
    },
    $axios: {
      async get(url) {
        if (url.includes('/workflow-instances/')) return { state: 'approved' }
        if (++attempts === 1) throw new Error('Temporary network error')
        return { state: 'approved', result: { actions: [{ type: 'download_replay' }] } }
      }
    }
  })
  try {
    await vm.load()
    assert.equal(vm.object.state, 'pending')
    t.mock.timers.tick(15000)
    await new Promise(setImmediate)
    assert.equal(attempts, 2)
    assert.equal(vm.object.state, 'approved')
    assert.equal(vm.object.result.actions.length, 1)
    t.mock.timers.tick(15000)
    await new Promise(setImmediate)
    assert.equal(attempts, 2)
  } finally {
    panel.beforeUnmount.call(vm)
  }
})

test('stale ticket detail responses cannot overwrite a newer poll, organization or unmounted page', async () => {
  const panel = await workflowPanel()
  for (const change of ['poll', 'organization', 'unmount']) {
    const details = []
    const object = {
      id: 'ticket',
      org_id: 'original',
      workflow_instance: 'workflow',
      state: 'pending'
    }
    const vm = bindMethods(panel, {
      ...panel.data(),
      object,
      $axios: {
        get(url) {
          if (url.includes('/workflow-instances/')) return Promise.resolve({ state: 'approved' })
          return new Promise((resolve) => details.push(resolve))
        }
      }
    })
    for (const key of ['workflowKey', 'requestConfig']) {
      Object.defineProperty(vm, key, { get: () => panel.computed[key].call(vm) })
    }
    try {
      const old = vm.load()
      await new Promise(setImmediate)
      if (change === 'poll') {
        const latest = vm.load(true)
        await new Promise(setImmediate)
        details[1]({ state: 'approved', result: { actions: ['current'] } })
        await latest
      } else if (change === 'organization') {
        vm.object = { ...object, org_id: 'another' }
        panel.watch.workflowKey.handler.call(vm)
        await new Promise(setImmediate)
        details[1]({ state: 'approved', result: { actions: ['current'] } })
        await new Promise(setImmediate)
      } else {
        panel.beforeUnmount.call(vm)
      }
      details[0]({ state: 'rejected', result: { actions: ['stale'] } })
      await old
      assert.notEqual(object.state, 'rejected')
      assert.notEqual(vm.object.state, 'rejected')
      if (change !== 'unmount') assert.deepEqual(vm.object.result.actions, ['current'])
    } finally {
      panel.beforeUnmount.call(vm)
    }
  }
})

test('approved workflows keep refreshing while the business task is processing', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const panel = await workflowPanel()
  const object = {
    id: 'ticket',
    org_id: 'org',
    workflow_instance: 'workflow',
    state: 'approved',
    result: { state: 'queued', processing: true }
  }
  let nextResult = { state: 'running', processing: true }
  let reads = 0
  const vm = bindMethods(panel, {
    ...panel.data(),
    object,
    instance: { state: 'approved' },
    $axios: {
      async get(url, config) {
        reads++
        assert.deepEqual(config, { params: { oid: 'org' } })
        return url.includes('/workflow-instances/')
          ? { state: 'approved' }
          : { state: 'approved', result: nextResult }
      }
    }
  })
  for (const key of ['workflowKey', 'requestConfig']) {
    Object.defineProperty(vm, key, { get: () => panel.computed[key].call(vm) })
  }
  try {
    await vm.load()
    assert.equal(object.result.state, 'running')
    assert.equal(reads, 2)
    nextResult = { state: 'success', processing: false }
    t.mock.timers.tick(15000)
    await new Promise(setImmediate)
    assert.equal(object.result.state, 'success')
    assert.equal(reads, 4)
    t.mock.timers.tick(30000)
    await new Promise(setImmediate)
    assert.equal(reads, 4, 'completed execution must stop polling')
  } finally {
    panel.beforeUnmount.call(vm)
  }
})

async function timedApproval(deadline) {
  const panel = await workflowPanel()
  const vm = bindMethods(panel, {
    ...panel.data(),
    object: { id: 'ticket', org_id: 'org', workflow_instance: 'instance' },
    instance: {
      state: 'running',
      applicant: 'applicant',
      nodes: [
        {
          id: 'node',
          type: 'approval',
          state: 'running',
          deadline,
          config: { allow_transfer: true, allow_add_approver: true },
          tasks: [{ id: 'task', assignee: 'reviewer', state: 'pending' }]
        }
      ]
    },
    $store: { state: { users: { profile: { id: 'reviewer' } } } },
    $route: { name: 'TicketDetail' },
    $emit() {},
    $t: (key) => key
  })
  for (const [key, getter] of Object.entries(panel.computed)) {
    Object.defineProperty(vm, key, { get: getter.bind(vm) })
  }
  vm.load = async () => {}
  panel.watch.instance.call(vm, vm.instance)
  return { panel, vm }
}

test('applicant actions follow the active workflow and the ticket reapply permission independently', async () => {
  const { vm } = await timedApproval(null)
  assert.ok(vm.myTask)
  assert.equal(vm.canWithdraw, false)
  assert.equal(vm.canReapply, false)

  vm.$store.state.users.profile.id = 'applicant'
  assert.equal(vm.canWithdraw, true)
  assert.equal(vm.canReapply, false)
  vm.object.reapply_action = 'reapply'
  assert.equal(vm.canReapply, true)
  vm.$route.name = 'AuditTicketList'
  assert.equal(vm.canWithdraw, false)
  assert.equal(vm.canReapply, false)

  vm.$route.name = 'TicketDetail'
  vm.instance.state = 'cancelled'
  assert.equal(vm.canWithdraw, false)
  assert.equal(vm.canReapply, true)
  assert.equal(vm.applicantHeading, 'WFRequestWithdrawn')
  vm.instance = null
  vm.object.workflow_instance = null
  assert.equal(vm.canReapply, true, 'older tickets may not have a workflow instance')
  assert.equal(vm.applicantHeading, '')
})

test('the applicant heading names only a single pending approver', async () => {
  const { vm } = await timedApproval(null)
  vm.$t = (key, params) => params?.name || key
  const tasks = vm.currentNode.tasks
  tasks[0].assignee_snapshot = { name: 'Alice' }
  tasks.push({ state: 'approved', assignee_snapshot: { name: 'Bob' } })
  assert.equal(vm.applicantHeading, 'Alice')
  tasks[1].state = 'pending'
  assert.equal(vm.applicantHeading, 'TicketPendingApproval')
})

test('deadline disables approval controls without waiting for the next poll', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { vm } = await timedApproval(new Date(61000).toISOString())
  assert.equal(vm.deadlinePassed, false)
  t.mock.timers.tick(59999)
  assert.equal(vm.deadlinePassed, false)
  t.mock.timers.tick(1)
  assert.equal(vm.deadlinePassed, true)
  assert.equal(vm.instance.state, 'running', 'the server still owns the final state')
  assert.equal(vm.deadlineTimer, null)

  const source = await readFile(
    new URL('../src/views/tickets/components/WorkflowPanel.vue', import.meta.url),
    'utf8'
  )
  const template = source.slice(
    source.indexOf('<div v-if="myTask" class="approval-actions">'),
    source.indexOf('<el-timeline')
  )
  const render = new Function(
    'Vue',
    compile(template, { mode: 'function', prefixIdentifiers: true }).code
  )(Vue)
  const app = Vue.createSSRApp({
    render,
    setup: () => ({
      myTask: vm.myTask,
      currentNode: vm.currentNode,
      canWithdraw: vm.canWithdraw,
      deadlinePassed: vm.deadlinePassed,
      instance: vm.instance,
      comment: '',
      busy: false,
      savingRequest: false,
      editingRequest: false,
      decide: vm.decide,
      openReassign: vm.openReassign
    })
  })
  app.config.globalProperties.$t = vm.$t
  app.component('ElButton', ElButton)
  app.component('ElInput', ElInput)
  app.component('ElIcon', { template: '<span><slot /></span>' })
  app.component('EditPen', { template: '<span />' })
  app.provide(ID_INJECTION_KEY, { prefix: 100, current: 0 })
  const html = await renderToString(app)
  const buttons = html.match(/<button\b[^>]*>/g)
  assert.equal(buttons.length, 4)
  assert.ok(
    buttons.every((button) => /\bdisabled\b/.test(button)),
    html
  )
  assert.match(html, /<textarea[^>]*disabled/)
})

test('late clicks and an already open reassignment dialog cannot submit after the deadline', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { vm } = await timedApproval(new Date(2000).toISOString())
  vm.openReassign('transfer')
  assert.equal(vm.reassignVisible, true)
  vm.target = 'replacement'
  let posts = 0
  vm.$axios = {
    post: async () => {
      posts++
    }
  }
  t.mock.timers.setTime(3000)
  for (const operation of ['approve', 'reject', 'transfer', 'add-approver', 'cancel']) {
    await vm.decide(operation)
  }
  assert.equal(posts, 0)
  assert.equal(vm.deadlinePassed, true)
  vm.reassignVisible = false
  vm.openReassign('add-approver')
  assert.equal(vm.reassignVisible, false)
})

test('deadline timers follow refreshed nodes and stop while the panel is inactive', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const { panel, vm } = await timedApproval(new Date(2000).toISOString())
  vm.instance.nodes[0].deadline = new Date(4000).toISOString()
  panel.watch.instance.call(vm, vm.instance)
  t.mock.timers.tick(1500)
  assert.equal(vm.deadlinePassed, false)
  panel.deactivated.call(vm)
  t.mock.timers.tick(2000)
  assert.equal(vm.now, 1000)
  panel.activated.call(vm)
  assert.equal(vm.deadlinePassed, true)
  vm.instance.nodes[0].deadline = null
  panel.watch.instance.call(vm, vm.instance)
  assert.equal(vm.deadlinePassed, false)
  assert.equal(vm.deadlineTimer, null)
  vm.instance.nodes[0].deadline = new Date(10000).toISOString()
  panel.watch.instance.call(vm, vm.instance)
  panel.beforeUnmount.call(vm)
  t.mock.timers.tick(10000)
  assert.equal(vm.now, 4500)
})

test('withdrawal and approval have separate, optional comments', async () => {
  const source = await readFile(
    new URL('../src/views/tickets/components/WorkflowPanel.vue', import.meta.url),
    'utf8'
  )
  const inputs = [...source.matchAll(/<el-input\s+v-model="(\w+)"[\s\S]*?\/>/g)]
  for (const [field, expected] of [
    ['withdrawReason', 'WFWithdrawReason'],
    ['comment', 'WFDecisionComment']
  ]) {
    const input = inputs.find((match) => match[1] === field)[0]
    const render = new Function(
      'Vue',
      compile(input, { mode: 'function', prefixIdentifiers: true }).code
    )(Vue)
    const app = Vue.createSSRApp({
      render,
      setup: () => ({ [field]: '', busy: false, deadlinePassed: false })
    })
    app.config.globalProperties.$t = (key) => key
    app.component('ElInput', ElInput)
    app.provide(ID_INJECTION_KEY, { prefix: 100, current: 0 })
    const html = await renderToString(app)
    assert.ok(html.includes(`placeholder="${expected}"`), html)
    assert.doesNotMatch(html, /<textarea[^>]*\brequired\b/)
  }
})

test('password-change polling and manual refresh update only the result and keep the 15-second interval', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const panel = await workflowPanel()
  const object = {
    id: 'ticket',
    org_id: 'org',
    workflow_instance: 'workflow',
    type: { value: 'change_secret' },
    state: { value: 'approved' },
    title: 'Original title',
    request_items: [{ name: 'accounts', value: 'account' }],
    cc_users: [{ id: 'cc-user' }],
    result: { state: 'queued', processing: true }
  }
  const original = { ...object }
  const instance = { state: 'approved', nodes: [] }
  const reads = []
  let nextResult = {
    state: 'running',
    processing: true,
    counts: { total: 2, success: 1, pending: 1 }
  }
  const vm = bindMethods(panel, {
    ...panel.data(),
    object,
    instance,
    comment: 'Keep this draft',
    $axios: {
      async get(url, config) {
        reads.push(url)
        assert.deepEqual(config, { params: { oid: 'org' } })
        return {
          ...object,
          title: 'Changed title',
          request_items: [],
          cc_users: [],
          result: nextResult
        }
      }
    }
  })
  for (const key of ['workflowKey', 'requestConfig']) {
    Object.defineProperty(vm, key, { get: () => panel.computed[key].call(vm) })
  }
  try {
    await vm.load()
    assert.strictEqual(object.result, nextResult)
    t.mock.timers.tick(14999)
    await new Promise(setImmediate)
    assert.equal(reads.length, 1)
    t.mock.timers.tick(1)
    await new Promise(setImmediate)
    assert.equal(reads.length, 2)
    nextResult = { state: 'success', processing: false }
    await vm.load(true, true)
    assert.strictEqual(object.result, nextResult)
    assert.deepEqual(reads, Array(3).fill('/api/v1/tickets/tickets/ticket/'))
    for (const key of Object.keys(original).filter((key) => key !== 'result')) {
      assert.strictEqual(object[key], original[key], key)
    }
    assert.strictEqual(vm.instance, instance)
    assert.equal(vm.comment, 'Keep this draft')
    assert.equal(vm.refreshing, false)
    t.mock.timers.tick(30000)
    await new Promise(setImmediate)
    assert.equal(reads.length, 3)
  } finally {
    panel.beforeUnmount.call(vm)
  }
})

test('result refresh preserves the previous progress on failure and retries without reloading the workflow', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const panel = await workflowPanel()
  const result = { state: 'running', processing: true }
  let attempts = 0
  const vm = bindMethods(panel, {
    ...panel.data(),
    object: { id: 'ticket', type: 'change_secret', workflow_instance: 'workflow', result },
    instance: { state: 'approved' },
    $axios: {
      async get(url) {
        assert.equal(url, '/api/v1/tickets/tickets/ticket/')
        if (++attempts === 1) throw new Error('Temporary network error')
        return { result: { state: 'failed', processing: false } }
      }
    }
  })
  try {
    await vm.load()
    assert.strictEqual(vm.object.result, result)
    t.mock.timers.tick(15000)
    await new Promise(setImmediate)
    assert.equal(attempts, 2)
    assert.equal(vm.object.result.state, 'failed')
    t.mock.timers.tick(30000)
    await new Promise(setImmediate)
    assert.equal(attempts, 2)
  } finally {
    panel.beforeUnmount.call(vm)
  }
})

test('result refresh avoids overlapping requests and ignores responses after leaving or switching tickets', async () => {
  const panel = await workflowPanel()
  for (const change of ['ticket', 'organization', 'deactivate', 'unmount']) {
    let resolve,
      requests = 0
    const object = {
      id: 'ticket',
      org_id: 'org',
      type: 'change_secret',
      workflow_instance: 'workflow',
      result: {}
    }
    const vm = bindMethods(panel, {
      ...panel.data(),
      object,
      instance: { state: 'approved' },
      $axios: {
        get() {
          requests++
          return new Promise((done) => {
            resolve = done
          })
        }
      }
    })
    Object.defineProperty(vm, 'workflowKey', { get: () => panel.computed.workflowKey.call(vm) })
    const pending = vm.load(true, true)
    await vm.load(true, true)
    assert.equal(requests, 1)
    if (change === 'ticket') vm.object = { ...object, id: 'another-ticket' }
    else if (change === 'organization') vm.object = { ...object, org_id: 'another-org' }
    else if (change === 'deactivate') panel.deactivated.call(vm)
    else panel.beforeUnmount.call(vm)
    resolve({ result: { state: 'success' } })
    await pending
    assert.deepEqual(object.result, {})
    panel.beforeUnmount.call(vm)
  }
})
