import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { parse } from '@vue/compiler-sfc'
import { compile } from '@vue/compiler-dom'
import { transformSync } from 'esbuild'
import * as Vue from 'vue'
import { renderToString } from 'vue/server-renderer'
import * as workspace from '../src/utils/jms/opsWorkspace.js'
import * as hosts from '../src/utils/jms/executionHosts.js'
import * as options from '../src/utils/jms/runOptions.js'

async function load(path, imports) {
  let code = await readFile(new URL('../src/views/ops/' + path, import.meta.url), 'utf8')
  let render
  if (path.endsWith('.vue')) {
    const { descriptor } = parse(code)
    code = descriptor.script.content
    if (path.endsWith('ExecutionQueue.vue')) {
      render = new Function(
        'Vue',
        compile(descriptor.template.content, { mode: 'function', prefixIdentifiers: true }).code
      )(Vue)
    }
  }
  const mod = { exports: {} }
  const js = transformSync(code, { format: 'cjs', loader: 'jsx' }).code
  new Function('module', 'exports', 'require', js)(mod, mod.exports, (name) => imports[name] || {})
  return render ? { ...mod.exports.default, render } : mod.exports
}

async function sidebar(executionQueue) {
  return load('Workspace/components/ExecutionQueue.vue', {
    '../../Execution/queue': { executionQueue, queueRefresh: Vue.ref(0) },
    '@/utils/jms/opsWorkspace': workspace,
    '@/utils/jms': { openTaskPage() {} },
    '@/layout/components/NavLeft/SidebarMenuLink.vue': ({ label, to }) =>
      Vue.h('a', { href: to.path + '?tab=' + to.query.tab }, label),
    '@/components/Tree/TreeChevron.vue': () => Vue.h('svg')
  })
}

test('sidebar keeps idle queues visible, scopes links, and offers stop only to authorized users', async () => {
  const queue = Vue.shallowRef(null)
  const component = await sidebar(queue)
  const route = {
    params: { workspaceSlug: 'devops' },
    query: { oid: 'org', workspace_org: 'team-org' }
  }
  const vm = {
    $route: route,
    $router: { resolve: () => ({ path: '/jobs/executions' }) },
    $store: { state: { opsWorkspace: { orgId: 'org' } }, getters: {} },
    $hideButtonTooltips: false,
    $t: (key) => key
  }
  async function render(showGroups = false, collapsed = false) {
    const app = Vue.createSSRApp({
      ...component, data: () => ({ ...component.data(), showGroups })
    }, { collapsed })
    Object.assign(app.config.globalProperties, vm)
    app.component('RouterLink', () => Vue.h('a'))
    app.component('ElIcon', () => Vue.h('i'))
    app.component('Close', () => Vue.h('i'))
    app.component('CircleClose', () => Vue.h('i'))
    return renderToString(app)
  }
  const idle = await render()
  assert.match(idle, /devops\/executions\?tab=queue/)
  assert.match(idle, /OpsJobConsole.ExecutionQueue/)
  assert.doesNotMatch(idle, /queue-toggle|queue-dot|queue-details/)
  const row = { id: '1234', name: 'build', task_id: 'task', queue_time: 67 }
  queue.value = {
    queued: { count: 10, items: [row] },
    running: { count: 1, items: [{ ...row, id: '5678', time_cost: 12, can_stop: true }] }
  }
  const closed = await render()
  assert.match(closed, /class="count">11</)
  assert.doesNotMatch(closed, /queue-details/)
  const compact = await render(true, true)
  assert.match(compact, /queue-dot/)
  assert.doesNotMatch(compact, /queue-details/)
  const html = await render(true)
  assert.match(html, /1m 7s/)
  assert.match(html, /12s/)
  assert.equal(html.match(/class="stop"/g)?.length, 1)
  assert.deepEqual(component.methods.history.call(vm, 'queued'), {
    path: '/jobs/w/devops/executions',
    query: { ...route.query, tab: 'queued' }
  })
  assert.deepEqual(component.methods.history.call({ ...vm, joined: true }, 'running'), {
    name: 'AllExecutions',
    query: { oid: 'org', tab: 'running' }
  })
})

test('switching scopes discards an in-flight response and cancels future polls', async () => {
  const queue = Vue.shallowRef(null)
  const { methods } = await sidebar(queue)
  const pending = Promise.withResolvers()
  const vm = { $axios: { get: () => pending.promise } }
  const response = methods.load.call(vm)
  methods.clear.call(vm)
  pending.resolve({ queued: { count: 2 } })
  await response
  assert.equal(queue.value, null)
  assert.equal(vm.timer, undefined)
})

test('execution lists and overview show the job and command separately and open the same run', async () => {
  const columns = await load('Execution/columns.js', { vue: Vue })
  const imports = { '@/views/ops/Execution/columns': columns, '@/utils/jms/opsWorkspace': workspace }
  const { default: history } = await load('Execution/index.vue', imports)
  const { default: overview } = await load('Overview/index.vue', imports)
  const vm = {
    $t: key => key, $router: { hasRoute: () => true },
    $store: { getters: { 'opsWorkspace/workspaces': [] } }
  }
  const recent = overview.computed.cards.call(vm).find(card => card.route === 'AllExecutions').table
  const list = joined => history.data.call({ ...vm, $route: { meta: { joined } } }).tableConfig
  const row = { id: 'run', job: { name: 'Nightly audit' }, material: 'shell:hostname', workspace_id: 'team' }
  for (const [table, joined] of [[list(false), false], [list(true), true], [recent, true]]) {
    const fields = table.columnsShow?.default || table.columns
    assert.deepEqual(fields.slice(0, 2), ['job', 'material'])
    if (table !== recent) assert.ok(table.columnsExclude.includes('job_template'))
    const job = table.columnsMeta.job.formatterArgs
    const command = table.columnsMeta.material.formatterArgs
    assert.equal(job.getTitle({ row }), 'Nightly audit')
    assert.equal(command.getTitle({ row }), 'shell:hostname')
    assert.equal(job.can({ row: { job: null } }), false)
    assert.equal(job.getTitle({ row: { job: null } }), '—')
    assert.equal(command.getTitle({ row: { id: 'run' } }), 'run')
    const route = { name: 'ExecutionDetail', params: { id: 'run' } }
    if (joined) route.query = { workspace: 'team' }
    assert.deepEqual(job.getRoute({ row }), route)
    assert.deepEqual(command.getRoute({ row }), route)
  }
})

test('history separates mode, result and retry scope while the overview only shows mode and result', async () => {
  const columns = await load('Execution/columns.js', {
    vue: Vue, '@/utils/jms/executionHosts': hosts, '@/utils/jms/runOptions': options
  })
  const imports = { '@/views/ops/Execution/columns': columns, '@/utils/jms/opsWorkspace': workspace }
  const vm = { $t: key => key, $router: { hasRoute: () => true }, $route: { meta: {} } }
  const { default: overview } = await load('Overview/index.vue', imports)
  const recent = overview.computed.cards.call(vm).find(card => card.route === 'AllExecutions').table
  assert.deepEqual(recent.columns, ['job', 'material', 'workspace_id', 'run_options', 'is_success', 'date_created'])
  const row = {
    run_options: { check: true }, is_finished: true, is_success: true,
    retry_of: null, retry_scope: { value: 'failed', label: 'Failed hosts' }
  }
  for (const path of ['Execution/index.vue', 'Job/JobDetail/JobHistory.vue']) {
    const { default: view } = await load(path, imports)
    const table = view.data.call(vm).tableConfig
    const fields = table.columnsShow?.default || table.columns
    const mode = fields.indexOf('run_options')
    assert.deepEqual(fields.slice(mode, mode + 3), ['run_options', 'is_success', 'retry_scope'])
    const { run_options, is_success, retry_scope } = table.columnsMeta
    assert.match(await renderToString(run_options.formatter(row)), /OpsRunOptions.ModeCheck/)
    assert.match(await renderToString(is_success.formatter(row)), /Success/)
    assert.match(await renderToString(retry_scope.formatter(row)), /OpsExecutionHosts.RetryFailedScope</)
    assert.match(await renderToString(run_options.formatter({})), /OpsRunOptions.ModeNormal/)
    assert.equal(retry_scope.formatter({ retry_scope: { value: '', label: '' } }), '—')
    assert.equal(retry_scope.formatter({ retry_scope: { value: 'all', label: 'All hosts' } }), 'All hosts')
  }
})

test('history filters preserve joined scope, counts, and queue order', async () => {
  const executionQueue = Vue.shallowRef({ queued: { count: 12 }, running: { count: 3 } })
  const { default: view } = await load('Execution/index.vue', { './queue': { executionQueue } })
  const phases = view.computed.phases.call({ $t: (key) => key })
  assert.equal(phases.find(p => p.value === 'queued').label, 'Queued (12)')
  const vm = {
    phases,
    $route: { query: { tab: 'queued' } },
    joined: true,
    tableConfig: { url: '/executions/?workspace_scope=joined' }
  }
  vm.phase = view.computed.phase.call(vm)
  assert.equal(
    view.computed.filteredTable.call(vm).url,
    '/executions/?workspace_scope=joined&phase=queued&order=date_created'
  )
  vm.$route.query.tab = 'queue'
  vm.phase = view.computed.phase.call(vm)
  assert.equal(view.computed.filteredTable.call(vm).url, '/executions/?workspace_scope=joined&status=running')
  vm.joined = false
  vm.tableConfig.url = '/executions/'
  assert.equal(view.computed.filteredTable.call(vm).url, '/executions/?status=running')
  vm.$route.query.tab = 'unexpected'
  assert.equal(view.computed.phase.call(vm), 'all')
})

test('cancel sends the original workspace and cannot silently stop a newly running job', async () => {
  const actions = []
  const { stopExecution, queueRefresh } = await load('Execution/queue.js', {
    vue: Vue,
    'element-plus': { ElMessageBox: { confirm: async () => {} } },
    '@/utils/jms/opsWorkspace': workspace
  })
  const vm = {
    $t: (key) => key,
    $axios: { post: (...args) => actions.push(args) },
    $message: { success() {} }
  }
  await stopExecution(vm, { task_id: 'run', workspace_id: 'space' }, true)
  assert.deepEqual(actions, [
    [
      '/api/v1/ops/job-executions/stop/',
      { task_id: 'run', queued_only: true },
      workspace.rowRequest('space')
    ]
  ])
  assert.equal(queueRefresh.value, 1)
})
