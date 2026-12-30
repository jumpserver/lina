import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { parse } from '@vue/compiler-sfc'
import { rowRequest } from '../src/utils/jms/opsWorkspace.js'
import { revisionUrl } from '../src/utils/jms/resourceRevisions.js'
import { rerunState } from '../src/utils/jms/executionHosts.js'
import { unpackRunOptions, runOptionOverrides } from '../src/utils/jms/runOptions.js'
import { groupLimitExamples, groupNames, idOf, INVENTORIES_URL } from '../src/utils/jms/targets.js'

// Use the actual handlers with controlled request timing, without loading the table's JSX.
async function methodsOf(file, imports) {
  const url = new URL('../src/views/ops/' + file, import.meta.url)
  const script = parse(await readFile(url, 'utf8')).descriptor.script.content
  const body = script.slice(script.lastIndexOf('  methods: {'))
  return new Function(...Object.keys(imports), 'return {' + body)(...Object.values(imports)).methods
}

const jobs = {
  ...await methodsOf('Job/index.vue', { revisionUrl, rowRequest, openTaskPage() {} }),
  onRunSubmitted() { this.refreshes = (this.refreshes || 0) + 1 }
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
  rerunState,
  openTaskPage() {}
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

test('pending parameter lookup and submit lock other runs and keep their job, version and options', async () => {
  const query = Promise.withResolvers()
  const post = Promise.withResolvers()
  const requests = []
  const vm = {
    ...jobs,
    $axios: {
      get(url) {
        requests.push(url)
        return query.promise
      },
      post(url, data) {
        requests.push(data)
        return post.promise
      }
    }
  }
  vm.confirmation = confirmation('A', 3, { check: true })
  const first = vm.confirmRun()
  await vm.startRun('B')
  await vm.openRunOptions('B')
  query.resolve({ parameters: [{ var_name: 'path' }] })
  await first
  assert.equal(vm.pendingRun.query, 'job=A&revision=3')
  assert.equal(vm.pendingRun.preview.name, 'A')
  assert.equal(vm.pendingRun.preview.versions.template, 3)
  vm.item = { id: 'B' }
  const sent = vm.runJobWithParams({ path: '/tmp' })
  await vm.runJobWithParams({ path: '/etc' })
  await vm.startRun('B')
  assert.equal(vm.refreshes, undefined)
  post.resolve({ task_id: 'one' })
  await sent
  assert.equal(vm.refreshes, 1)
  assert.deepEqual(requests, [
    '/api/v1/ops/variables/form-data/?job=A&revision=3',
    {
      job: 'A',
      revision: 3,
      preview_hash: 'verified',
      run_options: { check: true },
      parameters: { path: '/tmp' }
    }
  ])
  assert.equal(vm.runBusy, false)
  assert.equal(vm.showVariableDialog, false)
})

test('a late response after leaving the page cannot start an execution', async () => {
  const query = Promise.withResolvers()
  const vm = {
    ...jobs,
    $axios: {
      get: () => query.promise,
      post: () => assert.fail('unexpected execution')
    }
  }
  vm.confirmation = confirmation('A', 1)
  const running = vm.confirmRun()
  vm.runRequest.abort()
  query.resolve({ parameters: [] })
  await running
  assert.equal(vm.runBusy, false)
})

test('failed parameter request releases the lock and does not reuse a previous choice', async () => {
  const posted = []
  const vm = {
    ...jobs,
    $axios: {
      get: async () => {
        throw new Error('offline')
      },
      post: async (url, data) => {
        posted.push(data)
        return {}
      }
    }
  }
  vm.confirmation = confirmation('A')
  await assert.rejects(vm.confirmRun(), /offline/)
  vm.$axios.get = async () => ({ parameters: [] })
  vm.confirmation = confirmation('B', 2)
  await vm.confirmRun()
  assert.deepEqual(posted, [{ job: 'B', revision: 2, preview_hash: 'verified' }])
})

test('a stale run reopens the preview without submitting old parameters again', async () => {
  const posts = []
  const vm = {
    ...jobs,
    confirmation: { ...confirmation('A', 3, { check: true }), workspaceId: 'team' },
    $axios: {
      get: async () => ({ parameters: [{ var_name: 'path' }] }),
      async post(url, body, config) {
        posts.push([url, body, config.headers])
        if (url.endsWith('/preview-run/')) {
          return { ...confirmation('A', 3).preview, preview_hash: 'updated' }
        }
        throw { response: { data: { code: 'run_preview_changed' } } }
      }
    }
  }
  await vm.confirmRun()
  await vm.runJobWithParams({ path: '/tmp' })
  assert.equal(vm.showVariableDialog, false)
  assert.equal(vm.pendingRun, null)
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
        if (url.endsWith('/preview-run/')) return {preview_hash:'verified',versions:{template:4},runnable:1}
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
    ['/api/v1/ops/inventories/env/bindings/', { revision: 2 }],
    ['/api/v1/ops/variables/form-data/?job=A&revision=4', undefined]
  ])
  assert.deepEqual(posted, [{ job: 'A', revision: 4, preview_hash:'verified', run_options: { forks: 2 } }])
  assert.deepEqual(
    runOptionOverrides({ run_check: false, run_limit: [] }, content.run_options, 'playbook'),
    { check: false, limit: [] }
  )
})

test('retry latest requests its own secrets and submits only the prompted values', async () => {
  const posted = []
  const field = { var_name: 'token', required: true }
  const vm = {
    ...detail,
    object: { id: 'source' },
    hasRevisions: true,
    retryLatest: { model: true },
    rerun: { secrets: [] },
    $message: { success() {} },
    $router: { push() {} },
    $t: (key) => key,
    $axios: {
      get: async (url, config) => {
        assert.equal(url, '/api/v1/ops/job-executions/source/')
        assert.equal(config.params.rerun_revision, 'latest')
        return { rerun: { all: true, failed: true, secrets: [field] } }
      },
      post: async (url, data) => {
        if (url.endsWith('/preview-retry/')) return {preview_hash:'verified',runnable:1}
        posted.push(data)
        return { id: 'retry' }
      }
    }
  }
  await vm.retry('failed')
  await vm.confirmRetry()
  assert.deepEqual(vm.secretPrompt.fields, [field])
  await vm.confirmRetrySecrets()
  assert.ok(vm.secretPrompt.errors.token)
  assert.equal(posted.length, 0)
  vm.secretPrompt.values.token = 'sample'
  await vm.confirmRetrySecrets()
  vm.retryLatest.model = false
  await vm.retry('all')
  await vm.confirmRetry()
  assert.deepEqual(posted, [
    { scope: 'failed', revision: 'latest', preview_hash:'verified', secrets: { token: 'sample' } },
    { scope: 'all', revision: 'source', preview_hash:'verified' }
  ])
})

test('a run from all jobs keeps the row workspace across the parameter dialog', async () => {
  const requests = []
  const vm = {
    ...jobs,
    $axios: {
      async get(url, config) {
        requests.push([url, config.headers])
        return { parameters: [{ var_name: 'path' }] }
      },
      async post(url, data, config) {
        requests.push([url, data, config.headers])
        if (url.endsWith('/preview-run/')) return {preview_hash:'verified',versions:{template:2},runnable:1}
        return { task_id: 'one' }
      }
    }
  }
  await vm.startRun('A', {}, undefined, 'team-id')
  assert.equal(vm.confirmation.workspaceId, 'team-id')
  assert.equal(requests.length, 1)
  await vm.confirmRun()
  assert.equal(vm.pendingRun.query, 'job=A&workspace=team-id&revision=2')
  vm.item = { id: 'B', workspace_id: 'another' }
  await vm.runJobWithParams({ path: '/tmp' })
  const headers = { 'X-JMS-WORKSPACE': 'team-id' }
  assert.deepEqual(requests, [
    ['/api/v1/ops/job-templates/A/preview-run/', {run_options:undefined}, headers],
    ['/api/v1/ops/variables/form-data/?job=A&workspace=team-id&revision=2', headers],
    ['/api/v1/ops/job-executions/', {job: 'A',revision:2,preview_hash:'verified',parameters:{path:'/tmp'}},headers]
  ])
})

test('removing a favorite refreshes the collection and double clicks send one request', async () => {
  let posts = 0
  let reloads = 0
  const vm = {
    ...jobs, favorites:true, favoriting: new Set(),
    $refs: {list: {reloadTable: () => reloads++}},
    $axios: {async post(url, body, config) {
      posts++
      assert.equal(url, '/api/v1/ops/job-templates/A/favorite/')
      assert.deepEqual(body,{favorite:false})
      assert.equal(config.headers['X-JMS-WORKSPACE'],'team-id')
      return { is_favorite: false }
    }}
  }
  const row = {id:'A',workspace_id:'team-id', is_favorite:true}
  await Promise.all([vm.toggleFavorite(row),vm.toggleFavorite(row)])
  assert.equal(posts,1)
  assert.equal(reloads,1)
  assert.equal(row.is_favorite,false)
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
    const vm = { ...jobs, ...detail, object: { id: 'A' }, confirmation: pending, retryConfirmation: pending }
    await vm.confirmRun()
    await vm.confirmRetry()
    assert.equal(vm.confirmation, pending)
    assert.equal(vm.retryConfirmation, pending)
  }
})

test('schedule changes require confirmation and use the workspace of the selected row', async () => {
  const requests = []
  const row = { id: 'A', workspace_id: 'team', name: 'Backup', interval: 6 }
  const vm = {
    ...jobs,
    $t: key => key,
    $refs: { list: { reloadTable() {} } },
    $axios: { post: async (...args) => requests.push(args) },
    $confirm: async () => false
  }
  await vm.changeSchedule(row, 'pause')
  assert.equal(requests.length, 0)
  vm.$confirm = async label => label.includes('Backup') && label.includes('6')
  await vm.changeSchedule(row, 'resume')
  assert.deepEqual(requests, [['/api/v1/ops/job-templates/A/resume-schedule/', {}, rowRequest('team')]])
})
