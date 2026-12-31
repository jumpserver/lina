import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { parse } from '@vue/compiler-sfc'
import { isEqual, pick } from 'lodash-es'
import { copyTemplateVariable } from '../src/utils/jms/jobParameters.js'
import { scriptSource } from '../src/utils/jms/quickScript.js'
import { cleanRunOptions } from '../src/utils/jms/runOptions.js'
import { checkTargets, confirmedTargets, quickRequest } from '../src/views/ops/QuickRun/targets.js'

const url = new URL('../src/views/ops/Adhoc/QuickJob.vue', import.meta.url)
const script = parse(await readFile(url, 'utf8')).descriptor.script.content
const source = 'return {' + script.slice(script.indexOf('  watch: {'))
const scriptA = {
  id: 'a',
  args: 'echo {{ jms_token }}',
  variable: [
    { var_name: 'token', type: 'secret', form_data: { var_name: 'token', write_only: true } }
  ]
}

function setup(overrides = {}) {
  const sent = []
  const deps = {
    isEqual,
    pick,
    copyTemplateVariable,
    scriptSource,
    cleanRunOptions,
    checkTargets,
    confirmedTargets,
    quickRequest,
    createJobTemplate(data) {
      sent.push(data)
      return { task_id: 'task' }
    },
    ...overrides
  }
  const component = new Function(...Object.keys(deps), source)(...Object.values(deps))
  const vm = {
    ...component.methods,
    requestConfig: { headers: { 'X-JMS-ORG': 'org-a', 'X-JMS-WORKSPACE': 'team-a' } },
    $t: String,
    $tc: String,
    $message: { error: () => {} },
    $axios: {
      post: (_, request) => ({ runnable: request.targets, error: [] })
    },
    targets: { assets: ['one', 'two'], accounts: new Map([['one', 'ops'], ['two', 'ops']]), nodes: [], inheritedIds: new Set() },
    runas: 'ops',
    runOptions: {},
    executionInfo: {},
    setCostTimeInterval() {},
    writeExecutionOutput() {}
  }
  vm.onSelectAdhoc(scriptA)
  return { vm, sent, component, clear: () => component.watch.command.call(vm, '') }
}

for (const leave of ['deactivated', 'beforeUnmount']) {
  test(`leaving during command preflight discards late results after ${leave}`, async () => {
    const { vm, sent, component } = setup()
    const check = Promise.withResolvers()
    let signal
    vm.$axios.post = (_, data, config) => {
      signal = config.signal
      return check.promise
    }
    vm.start()
    const run = vm.onSubmitVariable({ token: 'old' })
    component[leave].call(vm)
    assert.equal(signal.aborted, true)
    check.resolve({ runnable: vm.targets.assets.map(id => ({ id, account: 'ops' })), error: [] })
    await run
    assert.equal(sent.length, 0)
    assert.equal(vm.confirmation, null)
    assert.equal(vm.checking, false)
    if (leave === 'deactivated') {
      vm.$axios.post = (_, data) => ({ runnable: data.targets, error: [] })
      vm.start()
      await vm.onSubmitVariable({ token: 'new' })
      assert.deepEqual(sent.map(item => item.parameters), [{ token: 'new' }])
    }
  })
}

test('unmount after submission leaves the command running without reviving the terminal', async () => {
  const create = Promise.withResolvers()
  const submitted = Promise.withResolvers()
  const { vm, component } = setup({
    createJobTemplate(data, config) {
      submitted.resolve(config)
      return create.promise
    }
  })
  vm.start()
  const run = vm.onSubmitVariable({ token: 'current' })
  const config = await submitted.promise
  component.beforeUnmount.call(vm)
  assert.deepEqual(config, vm.requestConfig)
  assert.equal(config.signal, undefined)
  create.resolve({ task_id: 'accepted' })
  await run
  assert.equal(vm.currentTaskId, '')
  assert.equal(vm.executionInfo.status, undefined)
})

test('a failed parameterized run cannot pass values to another script or a new command', async () => {
  for (const reset of ['switch', 'clear']) {
    const { vm, sent, clear } = setup()
    vm.targets.assets = []
    vm.start()
    await vm.onSubmitVariable({ token: 'previous' })
    assert.equal(sent.length, 0)
    if (reset === 'switch') {
      vm.onSelectAdhoc({ id: 'b', args: 'pwd' })
    } else {
      clear()
      assert.equal(vm.loadedScript, null)
      assert.equal(vm.variableQueryParam, '')
      vm.command = 'pwd'
    }
    vm.targets.assets = ['one']
    await vm.start()
    assert.equal(sent[0].args, 'pwd')
    assert.deepEqual(sent[0].parameters ?? {}, {})
    assert.equal(sent[0].variable, undefined)
  }
})

test('switching scripts discards a late target confirmation with old inputs', async () => {
  const { vm, sent } = setup()
  const check = Promise.withResolvers()
  vm.$axios.post = () => check.promise
  vm.start()
  const first = vm.onSubmitVariable({ token: 'previous' })
  vm.onSelectAdhoc({ id: 'b', args: 'pwd' })
  check.resolve({ runnable: [{ id: 'one', account: 'ops' }], error: [{ id: 'two' }] })
  await first
  assert.equal(vm.confirmation, null)
  assert.equal(sent.length, 0)
})

test('target confirmation keeps only current inputs and a retry asks again for its subset', async () => {
  const { vm, sent } = setup()
  vm.$axios.post = () => ({ runnable: [{ id: 'one', account: 'ops' }], error: [{ id: 'two' }] })
  vm.start()
  await vm.onSubmitVariable({ token: 'first', extra: 'unrelated' })
  assert.ok(vm.confirmation)
  assert.equal(sent.length, 0)
  await vm.start(['one'])
  vm.confirmation = null
  assert.deepEqual(sent[0].parameters, { token: 'first' })
  vm.viewConfirmRunAssets()
  vm.$axios.post = (_, request) => ({ runnable: request.targets, error: [] })
  await vm.start(['one'])
  vm.confirmation = null
  assert.equal(sent.length, 1)
  await vm.onSubmitVariable({ token: 'second' })
  assert.deepEqual(sent[1].assets, ['one'])
  assert.deepEqual(sent[1].parameters, { token: 'second' })
})
