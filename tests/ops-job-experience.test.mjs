import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { parse, compileScript } from '@vue/compiler-sfc'
import { transformSync } from 'esbuild'
import * as Vue from 'vue'
import { renderToString } from 'vue/server-renderer'
import { RouterLink } from 'vue-router'
import { orderRowActions } from '../src/components/Table/actionMenu.js'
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

test('script publication keeps its changelog and never sends job form state', async () => {
  const { default: view } = await load('Revision/PublishDialog.vue', {
    '@/utils/jms/resourceRevisions': revisions
  })
  const sent = []
  const vm = {
    ...view.methods, kind: 'script', resource: { id: 'script', latest_revision: { version: 1 } },
    $axios: {
      async post(url, body) {
        sent.push({ url, body })
        return { status: 201, data: { version: 2 } }
      }
    },
    $message: { success() {} }, $t: key => key, $emit() {}
  }
  Object.assign(vm, view.data.call(vm), { changelog: ' Fix parser ' })
  assert.equal(view.computed.nextVersion.call(vm), 'v2')
  await vm.submit()
  assert.deepEqual(sent, [
    { url: '/api/v1/ops/scripts/script/publish/', body: { changelog: 'Fix parser' } }
  ])
})

test('job history compares saved changes while script versions still support draft restoration', async () => {
  const { default: view } = await load('Revision/Revisions.vue', {
    '@/utils/jms/resourceRevisions': revisions, './labels': { revisionFieldLabels: () => ({ runas: 'Account' }) }
  })
  const calls = []
  const vm = {
    kind: 'jobTemplate', object: { id: 'job', latest_revision: { version: 3 }, code_source: { name: '', version: 2 } },
    $t: key => key, actions: () => ({ diff: (...args) => calls.push(args) })
  }
  Object.assign(vm, view.data.call(vm))
  const { columns, columnsMeta } = vm.tableConfig
  assert.deepEqual(columns, ['date_created', 'creator', 'changed_fields', 'code_version', 'actions'])
  assert.equal(columnsMeta.changed_fields.formatter({ version: 2, changed_fields: ['runas'] }), 'Account')
  assert.equal(columnsMeta.code_version.formatter({ version: 3, code_version: 2 }), 'v2')
  const revert = meta => meta.actions.formatterArgs.extraActions.find(action => action.name === 'revert')
  assert.equal(revert(columnsMeta).has, false)
  view.methods.diffRevision.call(vm, { version: 1 })
  view.methods.diffRevision.call(vm, { version: 3 })
  vm.kind = 'script'
  Object.assign(vm, view.data.call(vm))
  assert.equal(revert(vm.tableConfig.columnsMeta).has, true)
  view.methods.diffRevision.call(vm, { version: 1 })
  assert.deepEqual(calls, [[1, 3], [2, 3], [1, 'draft']])
})

test('only older inline code can be restored, never a target or account edit', async () => {
  const { default: view } = await load('Revision/RevisionViewDialog.vue')
  const vm = {
    version: 1, codeVersion: 2, revision: { content: { type: 'adhoc', code_version: 2 } },
    resource: { code_source: { name: '', version: 3 }, latest_revision: { version: 5 } }
  }
  const restore = () => view.computed.canRestoreCode.call(vm)
  assert.equal(restore(), true)
  vm.resource.code_source.version = 2
  assert.equal(restore(), false)
  vm.revision.content = { type: 'adhoc' }
  vm.codeVersion = null
  assert.equal(restore(), true)
  vm.revision.content.script = 'shared'
  assert.equal(restore(), false)
  vm.revision.content.script = null
  vm.resource.code_source = { name: 'script', version: 3 }
  assert.equal(restore(), false)
})

test('basic job details omit run statistics even when the API returns them', async () => {
  const { default: view } = await load('Job/JobDetail/JobDetail.vue', { '@/utils/jms/jobSource': jobSource })
  const { detailFields } = view.data.call({
    object: { id: 'job', type: 'adhoc', average_time_cost: 2.52, date_last_run: '2026-12-31T11:01:22Z' },
    $store: { getters: { 'opsWorkspace/perms': { edit: false } } },
    $t: key => key
  })
  assert.deepEqual(detailFields.map(field => field.key || field), [
    'name', 'Type', 'comment', 'date_updated', 'date_created'
  ])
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

test('restore code checks the saved job seen when the confirmation opened', async () => {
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

test('job lists keep one run button and only edit, schedule and delete in More', async t => {
  t.mock.method(Intl.DateTimeFormat.prototype, 'resolvedOptions', () => ({ timeZone: 'UTC' }))
  const { default: view } = await load('Job/index.vue', {
    './schedule': schedule,
    '@/composables/useDateTime': { toSafeLocalDateStr: () => '2026-12-31 19:17:00' },
    '@/views/ops/Execution/columns': await load('Execution/columns.js', { vue: Vue }),
    '@/components/Table/AutoDataTable/utils': { getTextDisplayWidth: label => label.length * 7 },
    vue: Vue, './sections': sections, '@/utils/jms/opsWorkspace': workspace,
    '@/utils/jms/jobSource': jobSource, '@/utils/jms/resourceRevisions': revisions
  })
  for (const [name, joined, scheduled, query] of [
    ['JobManagement', false, false, ''],
    ['RecentJobs', true, false, '?workspace_scope=joined&recent=1'],
    ['FavoriteJobs', true, false, '?workspace_scope=joined&favorites=1'],
    ['WorkspaceSchedules', false, true, '?scheduled=true'],
    ['ScheduledJobs', true, true, '?workspace_scope=joined&scheduled=true']
  ]) {
    const calls = []
    const config = view.data.call({
      startRun: (...args) => calls.push(args),
      $route: { name, meta: { joined }, params: { workspaceSlug: 'devops' }, query: {} },
      $router: { resolve: () => ({ path: '/jobs/job-templates' }) },
      $store: { getters: { 'opsWorkspace/perms': { isTeam: true } } },
      $hasPerm: () => true, $t: key => key
    })
    assert.equal(config.tableConfig.url, '/api/v1/ops/job-templates/' + query)
    assert.equal(config.tableConfig.columnsShow.default.includes('next_run'), scheduled)
    assert.equal(config.tableConfig.columnsShow.default.includes('run_as'), scheduled)
    const { columns, columnsShow, columnsMeta } = config.tableConfig
    if (scheduled) {
      const job = { is_periodic: true, crontab: '17 3 * * *', schedule_timezone: 'Asia/Shanghai', next_run: '2026-12-31T19:17:00Z' }
      assert.match(await renderToString(columnsMeta.periodic_display.formatter(job)), /Asia\/Shanghai/)
      assert.equal(columnsMeta.next_run.formatter(job), '2026-12-31 19:17:00 UTC')
      assert.equal(columnsMeta.next_run.formatter({ ...job, schedule_timezone: 'UTC' }), '2026-12-31 19:17:00')
      assert.equal(columnsMeta.next_run.formatter({ ...job, next_run: null }), '-')
    }
    for (const fields of [columns, columnsShow.default]) {
      assert.ok(fields.includes('code_source'))
      assert.ok(!fields.includes('latest_revision'))
      assert.ok(!fields.includes('has_unpublished_changes'))
      assert.ok(!fields.includes('last_status'))
      assert.ok(fields.includes('last_normal_status'))
      assert.equal(fields.indexOf('last_check_status'), fields.indexOf('last_normal_status') + 1)
    }
    const time = name === 'RecentJobs' ? 'last_used' : 'date_last_run'
    assert.ok(columns.includes(time))
    assert.ok(!columnsShow.default.includes(time))
    const { last_normal_status: normal, last_check_status: check } = columnsMeta
    assert.equal(normal.label, 'OpsJobConsole.LastNormal')
    assert.equal(check.label, 'OpsJobConsole.LastDryRun')
    assert.equal(check.formatter({}, null, null), '—')
    assert.match(await renderToString(normal.formatter({}, null, { value: 'failed', label: 'Failed' })), /danger.*Failed/)
    assert.match(await renderToString(check.formatter({}, null, { value: 'success', label: 'Success' })), /success.*Success/)
    const describe = columnsMeta.code_source.formatter
    assert.equal(describe({ module: { label: 'Shell' }, code_source: { name: '', version: 2 } }), 'Shell v2')
    assert.equal(describe({ code_source: { name: 'Backup', version: 3 } }), 'Backup v3')
    assert.equal(describe({ code_source: { name: 'Backup', version: null } }), 'Backup · OpsRevision.LatestPublished')
    const { hasUpdate, hasDelete, hasClone, extraActions } = columnsMeta.actions.formatterArgs
    assert.equal(hasUpdate, true)
    assert.equal(hasDelete, !joined)
    assert.equal(hasClone, false)
    assert.deepEqual(extraActions.map(action => action.name), ['run', 'editSchedule'])
    const [run, schedule] = extraActions
    assert.ok(schedule.order > 10 && schedule.order < 20)
    const actions = orderRowActions([{ name: 'edit' }, schedule, { name: 'delete' }, run])
    assert.deepEqual(actions.map(action => action.name), ['run', 'edit', 'editSchedule', 'delete'])
    assert.equal(run.splitAction, undefined)
    const row = { id: 'a', workspace_id: 'team' }
    run.callback({ row })
    assert.deepEqual(calls, [['a', {}, undefined, 'team']])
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
  for (const [field, value] of [['last_normal_status', 'running'], ['last_check_status', 'queued']]) {
    const before = calls
    onRunsLoaded({ data: [{ last_status: { value: 'success' }, [field]: { value } }], refresh })
    tick()
    assert.equal(calls, before + 1)
  }
  onRunsLoaded({ data: [{ last_normal_status: { value: 'failed' }, last_check_status: { value: 'success' } }], refresh })
  tick()
  assert.equal(calls, 5)
  hooks.onBeforeUnmount()
})

test('saving a job refreshes the list in the list behind the drawer', async () => {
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

test('a rerun links its short source ID to the full execution in the same workspace', async () => {
  const { default: view } = await load('Execution/ExecutionDetail/JobExecutionDetail.vue', {
    vue: Vue, 'vue-router': { RouterLink },
    '@/layout/components/GenericDetailPage/heading': await load('../../layout/components/GenericDetailPage/heading.js'),
    '@/utils/jms/opsWorkspace': workspace,
    '@/utils/jms/resourceRevisions': revisions,
    '@/utils/jms/runOptions': { runOptionsText: () => '-' }
  })
  const id = '9deedb39-d4bd-464c-8c3b-f661ad8b82a0'
  const vm = {
    ...view.methods,
    $t: key => key, $store: { getters: { 'opsWorkspace/workspaces': [] } },
    object: { id: 'rerun', workspace_id: 'team', retry_of: { id }, retry_scope: { label: 'Failed' } }
  }
  const source = () => view.computed.detailFields.call(vm).find(field => field.key === 'OpsExecutionHosts.RetryOf')
  const [scope, link] = source().formatter.call(vm)
  assert.equal(scope, 'Failed · ')
  assert.equal(link.type, RouterLink)
  assert.equal(link.children.default(), '9deedb39')
  assert.deepEqual(link.props.to, { name: 'ExecutionDetail', params: { id }, query: { workspace: 'team' } })
  vm.object.retry_of = null
  assert.equal(source(), undefined)
})

test('legacy job history displays schedules instead of a raw JSON diff', async () => {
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
  t.mock.method(Intl.DateTimeFormat.prototype, 'resolvedOptions', () => ({ timeZone: 'UTC' }))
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
  const props = Vue.reactive({ job: 'a' })
  const vm = scope.run(() => component.setup(props, { expose() {} }))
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
  assert.match(vm.display.value.planned, /00:00 Asia\/Shanghai/)
  assert.match(vm.display.value.local, /16:00 UTC/)
  props.job = 'b'
  await Vue.nextTick()
  assert.equal(vm.preview.value, null)
  t.mock.timers.tick(350)
  assert.equal(requests[2].body.job, 'b')
  requests[2].resolve({ next_run: '2026-12-30T00:00:00Z', timezone: 'UTC' })
  await Vue.nextTick()
  assert.equal(vm.display.value.local, '')
})
