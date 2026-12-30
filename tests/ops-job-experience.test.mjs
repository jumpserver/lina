import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { parse, compileScript } from '@vue/compiler-sfc'
import { transformSync } from 'esbuild'
import * as Vue from 'vue'
import * as library from '../src/views/ops/Library/library.js'
import * as workspace from '../src/utils/jms/opsWorkspace.js'
import * as jobSource from '../src/utils/jms/jobSource.js'
import * as sections from '../src/views/ops/Job/sections.js'
import * as schedule from '../src/views/ops/Job/schedule.js'
import * as revisions from '../src/utils/jms/resourceRevisions.js'

async function load(path, imports = {}) {
  let code = await readFile(new URL('../src/views/ops/' + path, import.meta.url), 'utf8')
  if (path.endsWith('.vue')) {
    const { descriptor } = parse(code)
    code = (descriptor.script || compileScript(descriptor, { id: path })).content
  }
  const mod = { exports: {} }
  const js = transformSync(code, { format: 'cjs', loader: 'jsx', jsxFactory: 'h' }).code
  new Function('module', 'exports', 'require', 'h', js)(mod, mod.exports, (id) => imports[id] || {}, Vue.h)
  return mod.exports
}

test('publish keeps the changelog and requires review and a second confirmation on conflict', async () => {
  const { default: view } = await load('Revision/PublishDialog.vue', {
    '@/utils/jms/resourceRevisions': revisions, '../Job/schedule': schedule
  })
  const sent = []
  const vm = {
    ...view.methods, kind: 'jobTemplate', resource: { id: 'job', edit_hash: 'old' },
    $axios: {
      async post(url, body) {
        sent.push(body)
        if (sent.length === 1) throw { response: { status: 409, data: { code: 'job_draft_conflict' } } }
        return { status: 201, data: { version: 2 } }
      },
      async get() { return { id: 'job', edit_hash: 'new' } }
    },
    $message: { success() {} }, $t: key => key, $emit() {}
  }
  Object.assign(vm, view.data.call(vm), { changelog: 'Change schedule' })
  vm.resource.edit_hash = 'background-refresh'
  await vm.submit()
  assert.equal(vm.conflict, true)
  assert.equal(vm.changelog, 'Change schedule')
  vm.onReviewed()
  assert.equal(vm.conflict, true)
  await vm.reviewLatest()
  assert.equal(vm.comparing, true)
  await vm.submit()
  assert.deepEqual(sent, [{ changelog: 'Change schedule', edit_hash: 'old' }])
  vm.onReviewed()
  assert.equal(sent.length, 1)
  assert.equal(vm.conflict, false)
  await vm.submit()
  assert.deepEqual(sent[1], { changelog: 'Change schedule', edit_hash: 'new' })
})

test('parameter editing blocks overlapping saves and keeps the conflicted values', async () => {
  const { default: view } = await load('Job/JobDetail/JobDetail.vue')
  const object = { edit_hash: 'old', variable: [] }
  const sent = []
  const vm = {
    ...view.methods, object, $message: { warning() {} }, $t: key => key,
    $axios: { async patch(url, body) {
      sent.push(body)
      throw { response: { data: { code: 'job_draft_conflict' } } }
    } }
  }
  const variable = [{ name: 'local' }]
  await Promise.all([vm.updateVariable(variable), vm.updateVariable([])])
  assert.deepEqual(sent, [{ edit_hash: 'old', variable }])
  assert.deepEqual(vm.object, { edit_hash: 'old', variable })
  assert.equal(vm.savingVariables, false)
})

test('restore checks the draft seen when the confirmation opened', async () => {
  const { default: view } = await load('Revision/RevisionActions.vue', {
    '@/utils/jms/resourceRevisions': revisions
  })
  const resource = { id: 'job', edit_hash: 'old' }
  let sent, warning
  await view.methods.revert.call({
    resource, kind: 'jobTemplate', $t: key => key,
    $confirm: async () => { resource.edit_hash = 'new' },
    $message: { warning(text) { warning = text } },
    $axios: { async post(url, body) {
      sent = body
      throw { response: { data: { code: 'job_draft_conflict' } } }
    } }
  }, 1)
  assert.deepEqual(sent, { version: 1, edit_hash: 'old' })
  assert.equal(warning, 'OpsJobConsole.RevertConflict')
})

test('job lists separate published versions, publication state and execution status', async () => {
  const heading = await load('heading.js', {
    '@/layout/components/GenericDetailPage/heading': { translator: vm => vm.$t },
    '@/utils/jms/resourceRevisions': revisions
  })
  const { default: view } = await load('Job/index.vue', {
    vue: Vue, './sections': sections, '@/utils/jms/opsWorkspace': workspace,
    '@/utils/jms/jobSource': jobSource, '@/utils/jms/resourceRevisions': revisions, '../heading': heading
  })
  for (const [name, joined, scheduled, query] of [
    ['JobManagement', false, false, ''],
    ['WorkspaceSchedules', false, true, '?scheduled=true'],
    ['ScheduledJobs', true, true, '?workspace_scope=joined&scheduled=true']
  ]) {
    const config = view.data.call({
      $route: { name, meta: { joined }, params: { workspaceSlug: 'devops' }, query: {} },
      $router: { resolve: () => ({ path: '/jobs/job-templates' }) },
      $store: { getters: { 'opsWorkspace/perms': { isTeam: true } } },
      $hasPerm: () => true, $t: key => key
    })
    assert.equal(config.tableConfig.url, '/api/v1/ops/job-templates/' + query)
    assert.equal(config.tableConfig.columnsShow.default.includes('next_run'), scheduled)
    assert.equal(config.tableConfig.columnsShow.default.includes('run_as'), scheduled)
    const { columns, columnsShow, columnsMeta } = config.tableConfig
    for (const fields of [columns, columnsShow.default]) {
      assert.equal(fields[fields.indexOf('latest_revision') + 1], 'has_unpublished_changes')
    }
    const version = columnsMeta.latest_revision.formatter
    const status = columnsMeta.has_unpublished_changes
    assert.equal(status.label, 'PublishStatus')
    assert.equal(columnsMeta.last_status.label, 'OpsJobConsole.ExecutionStatus')
    const job = { id: 'test', latest_revision: { version: 1 }, has_unpublished_changes: true }
    assert.equal(version(job), 'v1')
    assert.equal(status.formatter(job).children, 'OpsRevision.Unpublished')
    assert.equal(status.formatter(job).props.title, 'OpsRevision.UnpublishedTip')
    assert.equal(status.formatter({ ...job, has_unpublished_changes: false }).children, 'OpsRevision.Published')
    assert.equal(version({ id: 'test' }), '-')
    assert.equal(status.formatter({ id: 'test' }).children, 'OpsRevision.NeverPublished')
    assert.equal(config.sections.length, joined ? 0 : 2)
  }
})

test('overview waits for all collections and checks for unrun jobs before showing the guide', async () => {
  const { default: view } = await load('Overview/index.vue', {
    '@/views/ops/Library/library': library
  })
  const vm = {
    ...view.data(),
    cards: ['FavoriteJobs', 'RecentJobs', 'AllExecutions', 'ScheduledJobs', 'JobManagement'].map(
      (route) => ({ route })
    ),
    $router: { hasRoute: () => true },
    $store: { getters: { 'opsWorkspace/workspaces': [{ type: 'team', my_actions: ['edit'] }] } },
    onRunsLoaded() {}
  }
  const visible = () => view.computed.visibleCards.call(vm).map((card) => card.route)
  const guide = () => view.computed.showGuide.call(vm)
  for (const key of ['RecentJobs', 'AllExecutions', 'ScheduledJobs']) {
    view.methods.onCardLoaded.call(vm, key, { data: [] })
  }
  assert.equal(visible().length, 4)
  assert.equal(guide(), false)
  vm.counts.FavoriteJobs = 0
  assert.deepEqual(visible(), ['JobManagement'])
  vm.counts.JobManagement = 1
  assert.equal(guide(), false)
  vm.counts.JobManagement = 0
  assert.equal(guide(), true)
  vm.$store.getters['opsWorkspace/workspaces'][0].my_actions = ['view']
  assert.equal(guide(), false)
  view.deactivated.call(vm)
  assert.deepEqual(vm.counts, {})
})

test('refresh waits for each load and pauses when hidden, deactivated or finished', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const tab = new EventTarget()
  const saved = globalThis.document
  globalThis.document = tab
  t.after(() => {
    globalThis.document = saved
  })
  const hooks = {}
  const vue = Object.fromEntries(
    ['onMounted', 'onActivated', 'onDeactivated', 'onBeforeUnmount'].map((name) => [
      name,
      (fn) => {
        hooks[name] = fn
      }
    ])
  )
  const { useRunRefresh } = await load('Job/useRunRefresh.js', { vue })
  const { onRunsLoaded, onRunSubmitted } = useRunRefresh()
  hooks.onMounted()
  let calls = 0
  const refresh = () => calls++
  const tick = () => t.mock.timers.tick(10000)
  onRunsLoaded({ data: [{ last_status: null }], refresh })
  tick()
  assert.equal(calls, 0)
  onRunSubmitted()
  t.mock.timers.tick(0)
  tick()
  assert.equal(calls, 1)
  onRunsLoaded({ data: [{ last_status: { value: 'running' } }], refresh })
  tab.hidden = true
  tab.dispatchEvent(new Event('visibilitychange'))
  tick()
  assert.equal(calls, 1)
  tab.hidden = false
  tab.dispatchEvent(new Event('visibilitychange'))
  tick()
  assert.equal(calls, 2)
  onRunsLoaded({ data: [{ is_finished: false }], refresh })
  hooks.onDeactivated()
  tick()
  assert.equal(calls, 2)
  hooks.onActivated()
  tick()
  assert.equal(calls, 3)
  onRunsLoaded({ data: [{ is_finished: true }], refresh })
  tick()
  assert.equal(calls, 3)
  hooks.onBeforeUnmount()
})

test('job revision changes refresh the live schedule in the list behind the drawer', async () => {
  const calls = []
  const { default: detail } = await load('Job/JobDetail/index.vue', {
    '@/views/ops/Revision/refresh': { refreshRevisionedObject: () => calls.push('refresh') }
  })
  detail.methods.reloadObject.call({ JobDetail: { id: 'job' }, $emit: event => calls.push(event) })
  assert.deepEqual(calls, ['reload-table', 'refresh'])
})

test('daily schedules show local clock time and preserve other cron expressions', () => {
  const t = (key, args) => [key, args.time].join(' ')
  const display = crontab => schedule.scheduleText({ is_periodic: true, crontab }, t)
  assert.equal(display('5 3 * * *'), 'ReportMail.DailyAt 03:05')
  assert.equal(display('0 3 * * 1-5'), '0 3 * * 1-5')
})

test('the revision comparison shows job schedules instead of a raw JSON diff', async () => {
  const labels = await load('Revision/labels.js', {
    '@/layout/components/GenericDetailPage/heading': { translator: vm => vm.$t },
    '@/utils/jms/targets': { mergeRefs: () => ({}) },
    '../Job/schedule': schedule
  })
  const vm = { $t: key => key, $hasPerm: () => false }
  const resource = { owner: { id: 'alice', name: 'Alice' } }
  const names = await labels.bindingNamesOf(vm, 'jobTemplate', resource)
  const from = { is_periodic: true, interval: 2, run_as: 'owner', owner: 'alice' }
  const to = { is_periodic: false }
  const diff = { fields: [{ field: 'schedule', from, to, diff: 'raw JSON' }] }
  const [row] = revisions.diffFieldRows(diff, labels.revisionFieldLabels(vm), names)
  assert.equal(row.label, 'Plan')
  assert.equal(row.diff, '-2 Hour · OpsWorkspace.JobOwner · Alice\n+ManualExecution\n')
})

test('preview follows the active schedule and ignores a superseded response', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const data = Vue.reactive({ is_periodic: true, ...schedule.scheduleFields({ interval: 12 }) })
  const requests = []
  const { default: component } = await load('Job/SchedulePreview.vue', {
    vue: { ...Vue, onMounted: (fn) => fn(), inject: () => ({ getFormValue: () => data }) },
    'vue-i18n': { useI18n: () => ({ t: (key) => key, locale: Vue.ref('zh') }) },
    './schedule': schedule,
    '@/utils/request': {
      post(url, body, config) {
        const req = Promise.withResolvers()
        requests.push({ body, config, ...req })
        return req.promise
      }
    }
  })
  const scope = Vue.effectScope()
  t.after(() => scope.stop())
  const vm = scope.run(() => component.setup({ job: 'a' }, { expose() {} }))
  await Vue.nextTick()
  await Vue.nextTick()
  t.mock.timers.tick(350)
  assert.deepEqual(requests[0].body, { job: 'a', interval: 12, crontab: '' })
  data.schedule_mode = 'cron'
  await Vue.nextTick()
  assert.equal(requests[0].config.signal.aborted, true)
  t.mock.timers.tick(350)
  assert.deepEqual(requests[1].body, { job: 'a', interval: null, crontab: '0 0 * * *' })
  const result = { next_run: '2026-12-29T16:00:00Z', timezone: 'Asia/Shanghai' }
  requests[1].resolve(result)
  await Vue.nextTick()
  requests[0].resolve({ next_run: 'old' })
  await Vue.nextTick()
  assert.deepEqual(vm.preview.value, result)
  assert.match(vm.display.value, /00:00/)
})
