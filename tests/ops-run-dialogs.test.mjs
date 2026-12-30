import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { parse } from '@vue/compiler-sfc'
import { rowRequest, rowLocation } from '../src/utils/jms/opsWorkspace.js'
import { revisionUrl } from '../src/utils/jms/resourceRevisions.js'
import { scheduleText } from '../src/views/ops/Job/schedule.js'
import { parameterErrors } from '../src/utils/jms/jobParameters.js'
import { unpackRunOptions, runOptionOverrides } from '../src/utils/jms/runOptions.js'
import { groupLimitExamples, groupNames, idOf, INVENTORIES_URL } from '../src/utils/jms/targets.js'

// Use the actual handlers with controlled request timing, without loading the table's JSX.
async function methodsOf(file, imports) {
  const url = new URL('../src/views/ops/' + file, import.meta.url)
  const script = parse(await readFile(url, 'utf8')).descriptor.script.content
  const body = script
    .slice(script.lastIndexOf('  methods: {'))
    .split('\n  computed: {')[0]
    .replace(/},\s*$/, '}}')
  return new Function(...Object.keys(imports), 'return {' + body)(...Object.values(imports)).methods
}

const jobs = {
  ...(await methodsOf('Job/index.vue', {
    revisionUrl,
    scheduleText,
    rowRequest,
    parameterErrors,
    openTaskPage() {}
  })),
  onRunSubmitted() {
    this.refreshes = (this.refreshes || 0) + 1
  }
}
const options = await methodsOf('Job/JobRunOptionsDialog.vue', {
  rowRequest,
  runOptionOverrides,
  groupLimitExamples,
  groupNames,
  idOf,
  INVENTORIES_URL
})
const detail = await methodsOf('Execution/ExecutionDetail/JobExecutionDetail.vue', {
  rowRequest,
  rowLocation,
  parameterErrors,
  openTaskPage() {}
})

test('preview locks other runs and the reviewed job, workspace and options survive parameter entry', async () => {
  const query = Promise.withResolvers()
  const post = Promise.withResolvers()
  const requests = []
  const vm = {
    ...jobs,
    $axios: {
      post(url, data, config) {
        requests.push([url, data, config.headers])
        return requests.length === 1 ? query.promise : post.promise
      }
    }
  }
  const first = vm.startRun('A', { revision: 3 }, { check: true }, 'team')
  await vm.startRun('B')
  await vm.openRunOptions('B')
  query.resolve({
    preview_hash: 'verified',
    runnable: 1,
    versions: { template: 3 },
    parameters: [{ var_name: 'path' }]
  })
  await first
  vm.item = { id: 'B' }
  const sent = vm.confirmRun({ path: '/tmp' })
  await vm.confirmRun({ path: '/etc' })
  await vm.startRun('B')
  assert.equal(vm.refreshes, undefined)
  post.resolve({ task_id: 'one' })
  await sent
  assert.equal(vm.refreshes, 1)
  const headers = { 'X-JMS-WORKSPACE': 'team' }
  assert.deepEqual(requests, [
    [
      '/api/v1/ops/job-templates/A/preview-run/',
      { revision: 3, run_options: { check: true } },
      headers
    ],
    [
      '/api/v1/ops/job-executions/',
      {
        job: 'A',
        revision: 3,
        preview_hash: 'verified',
        run_options: { check: true },
        parameters: { path: '/tmp' }
      },
      headers
    ]
  ])
  assert.equal(vm.runBusy, false)
  assert.equal(vm.confirmation, null)
})

test('switching groups renews confirmation while preserving the selected version and options', async () => {
  const requests = []
  const vm = {
    ...jobs,
    $axios: {
      async post(url, body, config) {
        requests.push(body)
        assert.equal(config.headers['X-JMS-WORKSPACE'], 'ws')
        if (url.endsWith('/preview-run/')) {
          return {
            runnable: 1,
            versions: { template: 7 },
            preview_hash: body.run_options.target_group || 'all'
          }
        }
        return { task_id: 'one' }
      }
    }
  }
  await vm.startRun('A', {}, { check: true }, 'ws')
  await vm.changeRunGroup('web')
  await vm.confirmRun({ region: 'east' })
  assert.deepEqual(requests[1], { revision: 7, run_options: { check: true, target_group: 'web' } })
  assert.deepEqual(requests[2], {
    ...requests[1],
    job: 'A',
    parameters: { region: 'east' },
    preview_hash: 'web'
  })
})

test('a late response after leaving the page cannot start an execution', async () => {
  const query = Promise.withResolvers()
  const vm = { ...jobs, $axios: { post: () => query.promise } }
  const running = vm.startRun('A')
  vm.runRequest.abort()
  query.resolve({ preview_hash: 'stale', runnable: 1 })
  await running
  assert.equal(vm.runBusy, false)
  assert.equal(vm.confirmation, undefined)
})

test('failed preview releases the lock and parameter errors reopen the same form', async () => {
  let errors
  const vm = {
    ...jobs,
    $refs: {
      runDialog: {
        setErrors: (e) => {
          errors = e
        }
      }
    },
    $axios: {
      post: async () => {
        throw new Error('offline')
      }
    }
  }
  await assert.rejects(vm.startRun('A', { draft: true }), /offline/)
  assert.equal(vm.runBusy, false)
  vm.$axios.post = async () => ({
    preview_hash: 'verified',
    runnable: 1,
    versions: { template: 2 }
  })
  await vm.startRun('B')
  vm.$axios.post = async () => {
    throw { response: { data: { parameters: { region: 'invalid' } } } }
  }
  await vm.confirmRun({ region: 'x' })
  assert.deepEqual(errors, { region: 'invalid' })
  assert.equal(vm.confirmation.id, 'B')
})

function confirmation(id, version, options) {
  return {
    id,
    options,
    preview: {
      name: id,
      versions: { template: version },
      draft: !version,
      runnable: 1,
      preview_hash: 'verified'
    }
  }
}

test('a stale run reopens the preview without submitting old parameters again', async () => {
  const posts = []
  const vm = {
    ...jobs,
    confirmation: { ...confirmation('A', 3, { check: true }), workspaceId: 'team' },
    $axios: {
      async post(url, body, config) {
        posts.push([url, body, config.headers])
        if (url.endsWith('/preview-run/')) {
          return { ...confirmation('A', 3).preview, preview_hash: 'updated' }
        }
        throw { response: { data: { code: 'run_preview_changed' } } }
      }
    }
  }
  await vm.confirmRun({ path: '/tmp' })
  assert.deepEqual(posts[0][1].parameters, { path: '/tmp' })
  assert.equal(vm.confirmation.preview.preview_hash, 'updated')
  assert.equal(posts.length, 2)
  assert.deepEqual(posts[1], [
    '/api/v1/ops/job-templates/A/preview-run/',
    { revision: 3, run_options: { check: true } },
    { 'X-JMS-WORKSPACE': 'team' }
  ])
})

test('run options use the published defaults, type, groups and version on submit', async () => {
  const posted = []
  const requests = []
  const content = {
    type: 'playbook',
    inventory: 'env',
    inventory_revision: 2,
    run_options: { check: true, limit: ['web*'], tags: ['test'] }
  }
  const vm = {
    ...jobs,
    $axios: {
      get: async (url, config) => {
        requests.push([url, config.params])
        if (url.endsWith('/latest/')) return { version: 4, content }
        if (url.endsWith('/bindings/')) return { groups: ['web'] }
        return { parameters: [] }
      },
      post: async (url, data) => {
        if (url.endsWith('/preview-run/'))
          return { preview_hash: 'verified', versions: { template: 4 }, runnable: 1 }
        posted.push(data)
        return {}
      }
    }
  }
  await vm.openRunOptions('A')
  assert.equal(vm.item.type, 'playbook')
  const dialog = {
    ...options,
    item: vm.item,
    $axios: vm.$axios,
    fieldsMeta: { run_limit: {} },
    $t: (key) => key,
    $emit: (event, data) => {
      assert.equal(event, 'submit')
      dialog.submitted = vm.onRunOptions(data)
    }
  }
  await dialog.hintGroups()
  assert.equal(dialog.fieldsMeta.run_limit.el.placeholder, '@web')
  dialog.onSubmit({ ...unpackRunOptions(vm.item.run_options), run_forks: 2 })
  await dialog.submitted
  assert.equal(posted.length, 0)
  await vm.confirmRun()
  assert.deepEqual(requests, [
    ['/api/v1/ops/job-templates/A/revisions/latest/', undefined],
    ['/api/v1/ops/inventories/env/bindings/', { revision: 2 }]
  ])
  assert.deepEqual(posted, [
    { job: 'A', revision: 4, preview_hash: 'verified', run_options: { forks: 2 } }
  ])
  assert.deepEqual(
    runOptionOverrides({ run_check: false, run_limit: [] }, content.run_options, 'playbook'),
    { check: false, limit: [] }
  )
})

test('retry uses the previewed fields and options, and waits for explicit confirmation', async () => {
  const posts = []
  const vm = {
    ...detail,
    object: { id: 'source', workspace_id: 'team' },
    $store: { getters: { 'opsWorkspace/workspaces': [] } },
    hasRevisions: true,
    retryLatest: { model: true },
    $message: { success() {} },
    $router: { push() {} },
    $t: (key) => key,
    $axios: {
      post: async (url, data, config) => {
        assert.equal(config.headers['X-JMS-WORKSPACE'], 'team')
        if (url.endsWith('/preview-retry/'))
          return {
            preview_hash: 'verified',
            runnable: 1,
            parameters: [{ var_name: 'region' }, { var_name: 'token', write_only: true }]
          }
        posts.push(data)
        return { id: 'retry', workspace_id: 'team' }
      }
    }
  }
  await vm.retry('failed', { check: true })
  assert.equal(posts.length, 0)
  assert.equal(vm.retryConfirmation.preview.parameters.length, 2)
  await vm.confirmRetry({ region: 'west', token: 'sample' })
  vm.retryLatest.model = false
  await vm.retry('all')
  await vm.confirmRetry()
  assert.deepEqual(posts, [
    {
      scope: 'failed',
      revision: 'latest',
      preview_hash: 'verified',
      run_options: { check: true },
      parameters: { region: 'west', token: 'sample' }
    },
    { scope: 'all', revision: 'source', preview_hash: 'verified' }
  ])
})

test('execution detail refreshes until finished and ignores responses for another execution', async () => {
  const methods = await methodsOf('Execution/ExecutionDetail/index.vue', {
    rowRequest,
    openTaskPage() {}
  })
  const events = []
  const row = { id: 'one', workspace_id: 'ws', is_finished: false }
  const query = Promise.withResolvers()
  const vm = {
    ...methods,
    config: { url: '/executions' },
    JobExecutionDetail: row,
    onRunsLoaded: (e) => events.push(e),
    $axios: {
      get: (url, config) => {
        assert.equal(config.headers['X-JMS-WORKSPACE'], 'ws')
        return query.promise
      }
    }
  }
  vm.track(row)
  const response = vm.refreshExecution()
  await vm.refreshExecution()
  query.resolve({ ...row, is_finished: true })
  await response
  assert.deepEqual(
    events.map((e) => e.data[0].is_finished),
    [false, true]
  )
  vm.JobExecutionDetail = row
  const stale = vm.refreshExecution()
  vm.JobExecutionDetail = { id: 'two' }
  await stale
  assert.equal(vm.JobExecutionDetail.id, 'two')
})

test('removing a favorite refreshes the collection and double clicks send one request', async () => {
  let posts = 0
  let reloads = 0
  const vm = {
    ...jobs,
    favorites: true,
    favoriting: new Set(),
    $refs: { list: { reloadTable: () => reloads++ } },
    $axios: {
      async post(url, body, config) {
        posts++
        assert.equal(url, '/api/v1/ops/job-templates/A/favorite/')
        assert.deepEqual(body, { favorite: false })
        assert.equal(config.headers['X-JMS-WORKSPACE'], 'team-id')
        return { is_favorite: false }
      }
    }
  }
  const row = { id: 'A', workspace_id: 'team-id', is_favorite: true }
  await Promise.all([vm.toggleFavorite(row), vm.toggleFavorite(row)])
  assert.equal(posts, 1)
  assert.equal(reloads, 1)
  assert.equal(row.is_favorite, false)
})

test('only eligible executions show failed-host retry and legacy failures include unreachable hosts', async () => {
  const url = new URL(
    '../src/views/ops/Execution/ExecutionDetail/JobExecutionDetail.vue',
    import.meta.url
  )
  const script = parse(await readFile(url, 'utf8')).descriptor.script.content
  const computed = new Function('return {' + script.slice(script.indexOf('  computed: {')))()
    .computed
  const vm = {
    $t: (key) => key,
    hasRevisions: false,
    retry: (scope) => scope,
    rerun: { failed: 0, retryFailed: false }
  }
  const actions = () => computed.quickActions.call(vm).filter((action) => action.has !== false)
  assert.deepEqual(
    actions().map((action) => action.callbacks.click()),
    ['all']
  )
  vm.rerun.failed = 2
  assert.deepEqual(
    actions().map((action) => action.callbacks.click()),
    ['all']
  )
  vm.rerun.retryFailed = true
  assert.deepEqual(
    actions().map((action) => action.callbacks.click()),
    ['failed', 'all']
  )
  const summary = { failures: Object.freeze({ db: 'failed' }), dark: { web: 'unreachable' } }
  assert.deepEqual(computed.legacyFailures.call({ object: { summary } }), {
    db: 'failed',
    web: 'unreachable'
  })
  assert.deepEqual(computed.legacyFailures.call({ object: { summary }, hostResults: true }), {})
})

test('blocked previews cannot start jobs or retries', async () => {
  for (const preview of [{ runnable: 0 }, { runnable: 1, required_error: 'missing' }]) {
    const pending = { id: 'A', preview }
    const vm = {
      ...jobs,
      ...detail,
      object: { id: 'A' },
      confirmation: pending,
      retryConfirmation: pending
    }
    await vm.confirmRun()
    await vm.confirmRetry()
    assert.equal(vm.confirmation, pending)
    assert.equal(vm.retryConfirmation, pending)
  }
})

test('schedule changes require confirmation and use the workspace of the selected row', async () => {
  const requests = []
  const row = {
    id: 'A', workspace_id: 'team', name: 'Backup', interval: 6, is_periodic: true,
    draft_schedule: { is_periodic: true, interval: 12 }
  }
  const vm = {
    ...jobs,
    $t: (key) => key,
    $refs: { list: { reloadTable() {} } },
    $axios: { post: async (...args) => requests.push(args) },
    $confirm: async () => false
  }
  await vm.changeSchedule(row, 'pause')
  assert.equal(requests.length, 0)
  row.is_periodic = false
  row.schedule_paused_reason = 'Paused'
  vm.$confirm = async (label) => label.includes('Backup') && label.includes('6') && !label.includes('12')
  await vm.changeSchedule(row, 'resume')
  assert.deepEqual(requests, [
    ['/api/v1/ops/job-templates/A/resume-schedule/', {}, rowRequest('team')]
  ])
})
