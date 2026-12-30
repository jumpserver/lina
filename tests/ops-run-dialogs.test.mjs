import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { parse } from '@vue/compiler-sfc'
import { compile } from '@vue/compiler-dom'
import * as Vue from 'vue'
import { rowRequest, rowLocation } from '../src/utils/jms/opsWorkspace.js'
import { parameterErrors } from '../src/utils/jms/jobParameters.js'
import { unpackRunOptions, runOptionOverrides } from '../src/utils/jms/runOptions.js'
import { groupLimitExamples, groupNames } from '../src/utils/jms/targets.js'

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
    rowLocation,
    rowRequest,
    parameterErrors,
    openTaskPage() {}
  })),
  onRunSubmitted() {
    this.refreshes = (this.refreshes || 0) + 1
  }
}
const options = await methodsOf('Job/JobRunOptionsForm.vue', {
  runOptionOverrides,
  groupLimitExamples,
  groupNames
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
  query.resolve({
    preview_hash: 'verified',
    runnable: 1,
    versions: { template: 3 },
    parameters: [{ var_name: 'path' }]
  })
  await first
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
  await vm.updateRunOptions({ target_group: 'web' })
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
  await assert.rejects(vm.startRun('A'), /offline/)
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

test('editing options refreshes the reviewed version, keeps previous changes and never runs on submit', async () => {
  const posted = []
  const defaults = { check: true, limit: ['web*'], tags: ['test'] }
  const vm = {
    ...jobs,
    $axios: {
      async post(url, data, config) {
        assert.equal(config.headers['X-JMS-WORKSPACE'], 'team')
        posted.push([url, data])
        if (url.endsWith('/preview-run/')) {
          return {
            ...confirmation('A', 4).preview,
            preview_hash: 'review-' + posted.length,
            job_type: 'playbook',
            groups: [{ name: 'web' }],
            run_options: { ...defaults, ...data.run_options },
            runnable: data.run_options?.limit?.[0] === 'missing' ? 0 : 1
          }
        }
        return {}
      }
    }
  }
  await vm.startRun('A', {}, { target_group: 'web' }, 'team')
  function change(fields) {
    const form = {
      ...options,
      preview: vm.confirmation.preview,
      fieldsMeta: { run_limit: {} },
      $t: key => key,
      $emit(event, data) {
        assert.equal(event, 'submit')
        form.submitted = vm.updateRunOptions(data)
      }
    }
    form.hintGroups()
    assert.equal(form.fieldsMeta.run_limit.el.placeholder, '@web')
    form.onSubmit({ ...unpackRunOptions(form.preview.run_options), ...fields })
    return form.submitted
  }
  await change({ run_forks: 2, run_limit: ['missing'] })
  assert.equal(vm.confirmation.preview.runnable, 0)
  await vm.confirmRun()
  assert.equal(posted.length, 2)
  await change({ run_check: false, run_limit: [] })
  assert.equal(vm.confirmation.preview.runnable, 1)
  const run_options = { target_group: 'web', forks: 2, check: false, limit: [] }
  assert.deepEqual(posted[2], ['/api/v1/ops/job-templates/A/preview-run/', { revision: 4, run_options }])
  assert.equal(posted.length, 3)
  await vm.confirmRun({ region: 'east' })
  assert.deepEqual(posted[3], [
    '/api/v1/ops/job-executions/',
    { job: 'A', revision: 4, preview_hash: 'review-3', run_options, parameters: { region: 'east' } }
  ])
  assert.deepEqual(defaults, { check: true, limit: ['web*'], tags: ['test'] })
})

test('failed option preview leaves the last reviewed options and hash together', async () => {
  const current = confirmation('A', 4, { check: true })
  const vm = {
    ...jobs, confirmation: current,
    $axios: { post: async () => { throw new Error('offline') } }
  }
  await assert.rejects(vm.updateRunOptions({ check: false }), /offline/)
  assert.equal(vm.confirmation, current)
  assert.equal(vm.confirmation.options.check, true)
  assert.equal(vm.runBusy, false)
})

test('retry uses the previewed fields and options, and waits for explicit confirmation', async () => {
  const posts = []
  const vm = {
    ...detail,
    object: { id: 'source', workspace_id: 'team' },
    $store: { getters: { 'opsWorkspace/workspaces': [] } },
    hasRevisions: true,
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
  await vm.retry('failed', 'latest', { check: true })
  assert.equal(posts.length, 0)
  assert.equal(vm.retryConfirmation.preview.parameters.length, 2)
  await vm.confirmRetry({ region: 'west', token: 'sample' })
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

test('changing retry source drops manual options even at the same version, and locks submission until reviewed', async () => {
  const requests = []
  const next = Promise.withResolvers()
  const vm = {
    ...detail,
    object: { id: 'source' },
    hasRevisions: true,
    $axios: {
      async post(url, data) {
        assert.ok(url.endsWith('/preview-retry/'))
        requests.push(data)
        if (requests.length === 3) return next.promise
        return { preview_hash: 'original', versions: { template: 2 }, runnable: 2 }
      }
    }
  }
  await vm.retry('failed')
  await vm.updateRetryOptions({ limit: ['web'] })
  const switching = vm.retry('failed', 'latest')
  await vm.confirmRetry()
  assert.equal(vm.retryBusy, true)
  next.resolve({ preview_hash: 'latest', versions: { template: 2 }, runnable: 1 })
  await switching
  assert.deepEqual(vm.retryConfirmation.data, {
    scope: 'failed', revision: 'latest', preview_hash: 'latest'
  })
  await vm.updateRetryOptions({ check: false })
  assert.deepEqual(requests, [
    { scope: 'failed', revision: 'source' },
    { scope: 'failed', revision: 'source', run_options: { limit: ['web'] } },
    { scope: 'failed', revision: 'latest' },
    { scope: 'failed', revision: 'latest', run_options: { check: false } }
  ])
})

test('unavailable retry source cannot submit stale targets and allows another source', async () => {
  let calls = 0
  const vm = {
    ...detail,
    object: { id: 'source' },
    hasRevisions: true,
    $axios: {
      async post(url, data) {
        calls++
        if (data.revision === 'source') throw new Error('unavailable')
        return { preview_hash: 'verified', runnable: 1 }
      }
    }
  }
  await vm.retry('all')
  assert.equal(vm.retryConfirmation.preview, null)
  await vm.confirmRetry()
  await vm.retry('all', 'latest')
  assert.equal(vm.retryConfirmation.data.preview_hash, 'verified')
  await vm.retry('all', 'source')
  await vm.confirmRetry()
  assert.equal(vm.retryConfirmation.preview, null)
  assert.equal(calls, 3)
})

test('rerun results cache basic details and host results separately for each execution', async () => {
  const url = new URL('../src/views/ops/Execution/ExecutionDetail/index.vue', import.meta.url)
  const template = parse(await readFile(url, 'utf8')).descriptor.template.content
  const { code } = compile(template, { mode: 'function', prefixIdentifiers: true })
  const render = new Function('Vue', code)({
    ...Vue,
    resolveComponent: name => ({ name }),
    resolveDynamicComponent: name => ({ name })
  })
  function cacheKey(activeMenu, id) {
    const page = render({ config: { activeMenu }, JobExecutionDetail: { id } }, [])
    const cache = page.children.default().find(node => node.type === Vue.KeepAlive)
    const [tab] = cache.children
    return [cache.key, tab.key ?? tab.type]
  }
  const hosts = cacheKey('JobExecutionHosts', 'retry')
  assert.notDeepEqual(hosts, cacheKey('JobExecutionDetail', 'retry'))
  assert.notDeepEqual(hosts, cacheKey('JobExecutionHosts', 'source'))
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
    hasRevisions: true,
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

test('schedule opens in the local drawer or in the selected workspace', () => {
  const row = { id: 'job', workspace_id: 'team' }
  const calls = []
  const vm = {
    ...jobs, joined: false,
    $refs: { list: { onUpdate: payload => calls.push(payload) } },
    $store: { getters: { 'opsWorkspace/workspaces': [{ id: 'team', type: 'team' }] } },
    $router: { push: route => calls.push(route) }
  }
  vm.openSchedule(row)
  vm.joined = true
  vm.openSchedule(row)
  assert.deepEqual(calls, [
    { row, query: { schedule: '1' } },
    { name: 'JobUpdate', params: { id: 'job' }, query: { workspace: 'team', schedule: '1' } }
  ])
})
