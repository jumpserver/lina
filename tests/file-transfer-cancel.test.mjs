import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { parse } from '@vue/compiler-sfc'
import { checkTargets, confirmedTargets, quickRequest } from '../src/views/ops/QuickRun/targets.js'

const source = await readFile(new URL('../src/views/ops/File/index.vue', import.meta.url), 'utf8')
const script = parse(source)
  .descriptor.script.content.replace(/^import .*$/gm, '')
  .replace('export default', 'const component =')
const store = {
  getters: { currentOrgIsRoot: false, publicSettings: { FILE_UPLOAD_SIZE_LIMIT_MB: 100 } }
}
const deferred = () => {
  let resolve, reject
  const promise = new Promise((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}

function setup(overrides = {}) {
  const calls = { cancel: [], uploads: [], output: [] }
  const imports = {
    Term: {},
    RunActions: {},
    checkTargets,
    confirmedTargets,
    quickRequest,
    IBox: {},
    ConfirmRunAssetsDialog: {},
    store,
    createJobTemplate: async () => ({ id: 'job-1' }),
    getTaskDetail: async () => ({}),
    formatFileSize: String,
    JobUploadFile: (form, config) => {
      calls.uploads.push({ form, config })
      return new Promise((resolve, reject) =>
        config.signal.addEventListener('abort', () => {
          reject(Object.assign(new Error('cancelled'), { code: 'ERR_CANCELED' }))
        })
      )
    },
    cancelFileUpload: async (id) => {
      calls.cancel.push(id)
      return { cancelled: true }
    },
    ...overrides
  }
  const component = new Function(...Object.keys(imports), `${script}; return component`)(
    ...Object.values(imports)
  )
  const vm = {
    requestConfig: { headers: { 'X-JMS-ORG': 'org-a', 'X-JMS-WORKSPACE': 'team-a' } },
    $store: store,
    $hasPerm: () => true,
    $t: String,
    $tc: String,
    $message: { error: () => {} },
    xterm: { write: (text) => calls.output.push(text) },
    $refs: { upload: { clearFiles: () => assert.fail('Must not clear a running upload') } }
  }
  Object.assign(vm, component.data.call(vm))
  for (const [name, fn] of Object.entries(component.methods)) vm[name] = fn.bind(vm)
  vm.confirmation = {
    request: quickRequest({ assets: ['asset'], nodes: [] }, 'ops', 'skip', 'shell', true)
  }
  vm.uploadFileList = [
    { name: 'one.txt', raw: new Blob(['one']) },
    { name: 'two.txt', raw: new Blob(['two']) }
  ]
  vm.setCostTimeInterval = () => {
    calls.started = true
  }
  vm.writeExecutionOutput = () => {
    calls.started = true
  }
  return { vm, calls, component }
}

for (const leave of ['deactivated', 'beforeUnmount']) {
  test(`a late file precheck cannot create a job after ${leave}`, async () => {
    const check = deferred()
    let preview
    const creates = []
    const { vm, calls, component } = setup({
      createJobTemplate: (data) => creates.push(data),
      JobUploadFile: async () => ({ task_id: 'unexpected' })
    })
    vm.confirmation = null
    vm.targets = { assets: ['asset'], nodes: [], accounts: new Map([['asset', 'ops']]) }
    vm.targetCount = 1
    vm.$axios = {
      post(url, data, config) {
        preview = config
        return check.promise
      }
    }
    const run = vm.execute()
    assert.deepEqual(preview.headers, vm.requestConfig.headers)
    assert.equal(preview.signal.aborted, false)
    component[leave].call(vm)
    if (leave === 'deactivated') component.activated?.call(vm)
    assert.equal(preview.signal.aborted, true)
    check.resolve({ runnable: [{ id: 'asset', account: 'ops' }], error: [] })
    await run
    assert.equal(creates.length, 0)
    assert.equal(calls.started, undefined)
    assert.equal(vm.confirmation, null)
    assert.equal(vm.checking, false)
  })
}

test('a submitted upload keeps its workspace after unmount without restarting the terminal', async () => {
  const create = deferred()
  let creation
  const { vm, calls, component } = setup({
    createJobTemplate(data, config) {
      creation = config
      return create.promise
    },
    async JobUploadFile(form, config) {
      calls.uploads.push({ form, config })
      return { task_id: 'task-1' }
    }
  })
  const run = vm.onConfirmRunAsset(['asset'])
  assert.deepEqual(creation, vm.requestConfig)
  component.beforeUnmount.call(vm)
  create.resolve({ id: 'late-job' })
  await run
  assert.deepEqual(calls.cancel, [])
  assert.equal(calls.uploads.length, 1)
  const { form, config } = calls.uploads[0]
  assert.equal(form.get('job_id'), 'late-job')
  assert.deepEqual(config.headers, vm.requestConfig.headers)
  assert.equal(config.signal.aborted, false)
  assert.equal(calls.started, undefined)
  assert.deepEqual(calls.output, [])
})

test('stopping before unmount cancels the pending job in its original workspace', async () => {
  const create = deferred()
  const { vm, calls, component } = setup({
    createJobTemplate: () => create.promise,
    async cancelFileUpload(id, config) {
      calls.cancel.push({ id, config })
      return { cancelled: true }
    }
  })
  const run = vm.onConfirmRunAsset(['asset'])
  await vm.stopTransfer()
  component.beforeUnmount.call(vm)
  create.resolve({ id: 'late-job' })
  await run
  assert.deepEqual(calls.cancel, [{ id: 'late-job', config: vm.requestConfig }])
  assert.equal(calls.uploads.length, 0)
  assert.deepEqual(calls.output, [])
})

test('stop aborts the multipart upload and waits for server confirmation', async () => {
  const cancel = deferred()
  const { vm, calls } = setup({ cancelFileUpload: () => cancel.promise })
  const run = vm.onConfirmRunAsset(['asset'])
  await Promise.resolve()
  assert.equal(calls.uploads[0].form.getAll('files').length, 2)
  assert.deepEqual(calls.uploads[0].form.getAll('job_id'), ['job-1'])
  const stop = vm.stopTransfer()
  assert.equal(calls.uploads[0].config.signal.aborted, true)
  assert.equal(vm.running, true)
  assert.equal(vm.transferCancelled, false)
  cancel.resolve({ cancelled: true })
  await Promise.all([run, stop])
  assert.equal(vm.transferCancelled, true)
  assert.equal(vm.running, false)
  assert.equal(vm.showProgress, false)
  assert.equal(calls.started, undefined)
})

test('stop during job creation prevents upload and cancels the returned job', async () => {
  const create = deferred()
  const { vm, calls } = setup({ createJobTemplate: () => create.promise })
  const run = vm.onConfirmRunAsset(['asset'])
  await vm.stopTransfer()
  create.resolve({ id: 'late-job' })
  await run
  assert.deepEqual(calls.cancel, ['late-job'])
  assert.equal(calls.uploads.length, 0)
  assert.equal(vm.transferCancelled, true)
})

test('job creation failure while stopping restores controls', async () => {
  const create = deferred()
  const { vm } = setup({ createJobTemplate: () => create.promise })
  const run = vm.onConfirmRunAsset(['asset'])
  await vm.stopTransfer()
  create.reject(new Error('creation failed'))
  await run
  assert.equal(vm.running, false)
  assert.equal(vm.stopping, false)
  assert.equal(vm.transferCancelled, false)
})

test('late upload success cannot restart a cancelled transfer', async () => {
  const upload = deferred()
  const { vm, calls } = setup({ JobUploadFile: () => upload.promise })
  const run = vm.onConfirmRunAsset(['asset'])
  await Promise.resolve()
  await vm.stopTransfer()
  upload.resolve({ task_id: 'late-task' })
  await run
  assert.equal(vm.currentTaskId, '')
  assert.equal(vm.running, false)
  assert.equal(calls.started, undefined)
})

test('stop after upload cancels the server job, including its asset transfer', async () => {
  const { vm, calls } = setup({ JobUploadFile: async () => ({ task_id: 'task-1' }) })
  await vm.onConfirmRunAsset(['asset'])
  assert.equal(vm.currentTaskId, 'task-1')
  await vm.stopTransfer()
  assert.equal(vm.executionInfo.status, '')
  assert.deepEqual(calls.cancel, ['job-1'])
  assert.equal(vm.transferCancelled, true)
  assert.equal(vm.running, false)
})

test('failed cancellation stays retryable without reporting success', async () => {
  let attempts = 0
  const { vm } = setup({
    cancelFileUpload: async () => {
      if (++attempts === 1) throw new Error('offline')
      return { cancelled: true }
    }
  })
  const run = vm.onConfirmRunAsset(['asset'])
  await Promise.resolve()
  await vm.stopTransfer()
  assert.equal(vm.transferCancelled, false)
  assert.equal(vm.running, true)
  assert.equal(vm.stopping, false)
  await vm.stopTransfer()
  await run
  assert.equal(vm.transferCancelled, true)
  assert.equal(attempts, 2)
})

test('file removal and duplicate submissions are blocked during transfer', async () => {
  const { vm, calls } = setup()
  const run = vm.onConfirmRunAsset(['asset'])
  await Promise.resolve()
  vm.removeFile(vm.uploadFileList[0])
  vm.clearAllFiles()
  await vm.onConfirmRunAsset(['asset'])
  assert.equal(vm.uploadFileList.length, 2)
  assert.equal(calls.uploads.length, 1)
  await vm.stopTransfer()
  await run
})

test('an already completed transfer is not reported as cancelled', async () => {
  const { vm } = setup({
    JobUploadFile: async () => ({ task_id: 'task-1' }),
    cancelFileUpload: async () => ({ cancelled: false, task_id: 'task-1' })
  })
  let refreshed = false
  vm.getTaskStatus = () => {
    refreshed = true
  }
  await vm.onConfirmRunAsset(['asset'])
  await vm.stopTransfer()
  assert.equal(vm.transferCancelled, false)
  assert.equal(vm.running, false)
  assert.equal(refreshed, true)
})

test('task detail groups each asset once and keeps failure reasons', async () => {
  const { vm } = setup({
    getTaskDetail: async () => ({
      status: { value: 'failed' },
      summary: {
        ok: ['a', 'b'],
        skipped: ['a', 'c'],
        failures: { b: 'copy failed' },
        dark: { d: 'unreachable' },
        excludes: { e: 'no account' }
      }
    })
  })
  await vm.getTaskStatus()
  assert.equal(vm.executionInfo.status, 'failed')
  const groups = Object.fromEntries(
    vm.resultGroups.map((group) => [
      group.label,
      Object.fromEntries(group.rows.map((row) => [row.host, row.reason]))
    ])
  )
  assert.deepEqual(groups.Failed, { b: 'copy failed', d: 'unreachable' })
  assert.deepEqual(groups.Skipped, { c: '', e: 'no account' })
  assert.deepEqual(Object.keys(groups.Success), ['a'])
  assert.equal(vm.showLog, false)
})
