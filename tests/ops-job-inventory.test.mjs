import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { parse } from '@vue/compiler-sfc'
import { h, nextTick, ref } from 'vue'
import { Clock } from '@element-plus/icons-vue'
import { renderToString } from 'vue/server-renderer'
import * as recent from '../src/views/ops/QuickRun/recent.js'
import { watchAccounts } from '../src/views/ops/ExecutionTargets/accountCheck.js'
import * as Targets from '../src/utils/jms/targets.js'
import { poolAssetsUrl, poolAssetSelectProps } from '../src/views/ops/Workspace/poolAssets.js'
import * as rows from '../src/views/ops/Inventory/components/targetRows.js'
import * as asyncComponents from '../src/views/ops/Job/asyncComponents.js'
import { rowRequest } from '../src/utils/jms/opsWorkspace.js'
import * as schedule from '../src/views/ops/Job/schedule.js'
import { copyTemplateVariable } from '../src/utils/jms/jobParameters.js'
import * as jobSource from '../src/utils/jms/jobSource.js'
import * as runOptions from '../src/utils/jms/runOptions.js'
import * as credentials from '../src/utils/jms/credentials.js'

async function component(path, deps = {}) {
  const file = new URL('../src/views/ops/' + path + '.vue', import.meta.url)
  const { descriptor } = parse(await readFile(file, 'utf8'))
  const script = descriptor.script.content
    .replace(/^import[\s\S]*?from ['"][^'"]+['"]\s*$/gm, '')
    .replace('export default', 'return')
  return new Function(...Object.keys(deps), script)(...Object.values(deps))
}

const rangeEditor = await component('Inventory/components/TargetRanges', {
  ...Targets,
  ...rows,
  TargetPicker: {},
  ExecutionAccountSelect: {},
  TargetStatusTabs: {},
  ExecutionTargetPicker: {}
})

const quickPanel = await component('QuickRun/QuickTargetPanel')
const quickList = await component('QuickRun/QuickAssetList', {
  ...recent,
  ExecutionTargetPicker: {}, Dialog: {}, QuickTargetPanel: quickPanel
})

const selection = await component('ExecutionTargets/index', {
  ...Targets,
  poolAssetsUrl,
  AccountMatchOrder: {},
  AssetSelectDialog: {},
  UserAssetSelectDialog: {}
})

function targetSelection(excludeIds = []) {
  const vm = { ...selection.data(), excludeIds, $t: (key) => key }
  for (const [name, method] of Object.entries(selection.methods)) vm[name] = method.bind(vm)
  for (const [name, getter] of Object.entries(selection.computed)) {
    Object.defineProperty(vm, name, { get: getter.bind(vm) })
  }
  return vm
}

const job = await component('Job/JobUpdateCreate', {
  h, Clock,
  ...asyncComponents,
  Targets,
  ...jobSource,
  ...schedule,
  rowRequest,
  Select2: {},
  ResourceSelect: {},
  poolAssetSelectProps,
  ...runOptions,
  ...credentials,
  GenericCreateUpdatePage: {},
  EditPresence: {},
  i18n: { t: (key) => key },
  RUN_OPTION_FIELD_NAMES: [],
  runOptionFieldsMeta: () => ({}),
  InventorySelect: {},
  Required: { required: true },
  RevisionPinSelect: {},
  copyTemplateVariable,
  interval: { rules: [] },
  crontab: {}
})
const preview = await component('Inventory/components/TemplateTargetsPreview', {
  ...Targets,
  TargetsPreview: {}
})
const picker = await component('Job/components/InventorySelect', {
  ...Targets,
  Dialog: {},
  Select2: {},
  InventoryCreateUpdate: asyncComponents.InventoryCreateUpdate
})

function editor(hasPerm = () => true, { route = {}, overlay, perms = {} } = {}) {
  const vm = {
    ...job.methods,
    $hasPerm: hasPerm,
    $route: route,
    $context: { getScope: () => overlay },
    $t: (key) => key,
    $store: { getters: { 'opsWorkspace/perms': perms } },
    $axios: { get: async () => ({ groups: ['web'] }) }
  }
  return Object.assign(vm, job.data.call(vm))
}

test('only edits send the original hash, including save-and-run', async () => {
  const vm = editor()
  const original = { ...vm.initial, id: 'job', workspace_id: 'team', edit_hash: 'initial' }
  const clone = vm.afterGetFormValue(original)
  assert.equal(vm.editJob, null)
  assert.equal('edit_hash' in vm.cleanFormValue(clone), false)
  vm.editing = true
  const form = vm.afterGetFormValue(original)
  assert.equal(vm.editJob.workspaceId, 'team')
  form.args = 'echo local'
  for (const action of [{}, { confirm_after_save: true }]) {
    assert.equal(vm.cleanFormValue({ ...form, edit_hash: 'other', ...action }).edit_hash, 'initial')
  }
  vm.$nextTick = async () => {}
  vm.$refs = {}
  await vm.onSaveConflict({ code: 'job_draft_conflict' })
  assert.equal(vm.editConflict, true)
  assert.equal(vm.cleanFormValue(form).args, 'echo local')
  assert.equal(vm.cleanFormValue(form).edit_hash, 'initial')
})

test('new jobs defer optional controls and script editor dialogs', async () => {
  const vm = editor()
  vm.afterGetFormValue(vm.initial)
  assert.equal(vm.inputs.collapsed, true)
  for (const name of ['variable', 'references', 'input_bindings', 'inventory_credentials']) {
    assert.equal(vm.fieldsMeta[name].deferUntilExpanded, true)
    assert.equal(typeof vm.fieldsMeta[name].component.__asyncLoader, 'function')
  }
  assert.equal(typeof picker.components.InventoryCreateUpdate.__asyncLoader, 'function')
  assert.equal(vm.fieldsMeta.args.component, asyncComponents.InlineScriptEditor)
  const scriptEditor = await component('Job/components/InlineScriptEditor', {
    ...asyncComponents,
    CodeEditor: {},
    LoadTemplateLink: {}
  })
  assert.equal(typeof scriptEditor.components.VariableHelpDialog.__asyncLoader, 'function')
  assert.equal(scriptEditor.data().showHelpDialog, false)
})

test('new jobs select an inventory once and preview the same targets they save', async () => {
  const vm = editor()
  const form = vm.afterGetFormValue(vm.initial)
  const fields = vm.fields.find(([title]) => title === 'OpsInventory.Targets')[1]
  const visible = () => fields.filter((name) => !vm.fieldsMeta[name].hidden(form))
  assert.deepEqual(visible(), ['target_mode', 'targets'])
  form.targets = {ranges: [{kind:'assets', ids:['a'], account:'ops'}]}
  const direct = vm.cleanFormValue(form)
  assert.equal(direct.inventory, null)
  assert.equal(direct.runas_policy, 'skip')
  assert.equal(direct.targets.ranges[0].account, 'ops')
  assert.equal(vm.fieldsMeta.targets.component, asyncComponents.DirectTargets)
  form.target_mode = 'inventory'
  vm.fieldsMeta.target_mode.on.change(['inventory'], patch => Object.assign(form, patch))
  assert.deepEqual(visible(), ['target_mode', 'inventory'])
  assert.ok(vm.fieldsMeta.inventory.rules[0].required)
  const update = (patch) => Object.assign(form, patch)
  const select = {
    ...picker.methods,
    creating: true,
    $emit(event, id) {
      if (event === 'update:modelValue') form.inventory = id
      if (event === 'change') vm.fieldsMeta.inventory.on.change([id], update)
    }
  }
  const options = vm.fieldsMeta.target_group.options
  select.onCreated({ id: 'prod' })
  await Promise.resolve()
  assert.equal(select.creating, false)
  assert.deepEqual(visible(), ['target_mode', 'inventory', 'inventory_revision', 'target_group', 'target_preview'])
  assert.equal(vm.inventoryId, 'prod')
  assert.deepEqual(options, [
    { label: 'all · OpsInventory.AllHosts', value: '' },
    { label: 'OpsInventory.GroupAtRun', value: Targets.RUNTIME_GROUP },
    { label: '@web', value: 'web' }
  ])
  assert.equal(vm.cleanFormValue(form).target_group, '')
  assert.equal(preview.methods.body(form).target_group, '')
  form.target_group = Targets.RUNTIME_GROUP
  const runtime = vm.cleanFormValue(form)
  assert.equal(runtime.target_group, '')
  assert.equal(runtime.run_options.prompt_target_group, true)
  assert.equal(preview.methods.body(form).target_group, '')
  assert.equal(vm.afterGetFormValue(runtime).target_group, Targets.RUNTIME_GROUP)
  Object.assign(form, { inventory_revision: 2, runas: 'root', target_group: 'web' })
  const saved = vm.cleanFormValue(form)
  const body = preview.methods.body(form)
  for (const data of [saved, body]) {
    assert.equal(data.inventory, 'prod')
    assert.equal(data.inventory_revision, 2)
    assert.equal(data.account_mode, 'inventory')
    assert.equal(data.target_group, 'web')
    for (const key of [
      'assets',
      'nodes',
      'runas',
      'runas_policy',
      'account_overrides'
    ]) {
      assert.equal(key in data, false, key)
    }
  }
  assert.deepEqual(saved.targets, {})
})

test('legacy jobs preserve their scope and accounts until a different inventory is selected', () => {
  const vm = editor()
  const existing = {
    id: 'job',
    type: 'adhoc',
    runas: 'ops',
    runas_policy: 'skip',
    account_mode: 'custom',
    account_overrides: [{ kind: 'assets', ids: ['host'], account: 'db' }],
    target_group: 'web'
  }
  for (const source of [{ inventory: { id: 'old' } }, { targets: { assets: ['host'] } }]) {
    const form = vm.afterGetFormValue({ ...existing, ...source })
    assert.equal(vm.fieldsMeta.targets.component, asyncComponents.TargetsEditor)
    assert.equal(vm.fieldsMeta.target_preview.hidden(form), false)
    const saved = vm.cleanFormValue(form)
    assert.equal(saved.runas, 'ops')
    assert.equal(saved.account_mode, 'custom')
    assert.equal(saved.target_group, 'web')
    assert.deepEqual(saved.account_overrides, existing.account_overrides)
    if (source.inventory) assert.equal(saved.inventory, 'old')
    else assert.deepEqual(saved.targets.assets, ['host'])
  }
  const form = vm.afterGetFormValue({
    ...existing,
    inventory: 'old',
    inventory_revision: 3,
    inventory_credentials: ['cred']
  })
  form.inventory = 'new'
  vm.fieldsMeta.inventory.on.change(['new'], (patch) => Object.assign(form, patch))
  const saved = vm.cleanFormValue(form)
  assert.equal(saved.account_mode, 'inventory')
  assert.equal(saved.inventory_revision, null)
  assert.deepEqual(saved.inventory_credentials, [])
  assert.equal(saved.target_group, '')
})

test('inventory groups survive editing playbooks and reset on revision changes without stale options', async () => {
  const vm = editor()
  const loads = []
  vm.$axios.get = (url, config) => new Promise(resolve => loads.push({ url, config, resolve }))
  const form = vm.afterGetFormValue({
    id: 'job', type: 'playbook', project: 'project', inventory: 'prod',
    inventory_revision: 1, target_group: 'web', account_mode: 'inventory'
  })
  assert.equal(vm.fieldsMeta.target_group.hidden(form), false)
  assert.equal(vm.cleanFormValue(form).target_group, 'web')
  assert.equal(preview.methods.body(form).target_group, 'web')
  const bindings = loads.filter(load => load.url.includes('inventories/'))
  const update = patch => Object.assign(form, patch)
  form.inventory_revision = 2
  vm.fieldsMeta.inventory_revision.on.input([2], update)
  assert.equal(form.target_group, '')
  assert.equal(vm.cleanFormValue(form).target_group, '')
  assert.equal(preview.methods.body(form).target_group, '')
  assert.equal(loads.at(-1).config.params.revision, 2)
  loads.at(-1).resolve({ groups: ['db'] })
  await Promise.resolve()
  bindings[0].resolve({ groups: ['web'] })
  await Promise.resolve()
  assert.deepEqual(vm.fieldsMeta.target_group.options.map(opt => opt.value), ['', Targets.RUNTIME_GROUP, 'db'])
  form.target_group = 'db'
  vm.fieldsMeta.inventory.on.change(['staging'], update)
  assert.equal(form.target_group, '')
  assert.deepEqual(vm.fieldsMeta.target_group.options.map(opt => opt.value), [''])
})

test('quick commands keep direct asset and account selection', () => {
  const vm = editor()
  vm.instantTask = true
  const form = vm.afterGetFormValue({
    ...vm.initial,
    instant: true,
    assets: ['host'],
    runas: 'ops'
  })
  assert.ok(vm.fieldsMeta.inventory.hidden(form))
  assert.ok(!vm.fieldsMeta.runas.hidden(form))
  const saved = vm.cleanFormValue(form)
  assert.deepEqual(saved.assets, ['host'])
  assert.equal(saved.runas, 'ops')
  assert.equal('inventory' in saved, false)
  assert.equal('account_mode' in saved, false)
})

test('default usernames are normalized and validated independently of range accounts', () => {
  const data = Targets.normalizeDefinition({
    default_account: ' ops ',
    ranges: [{ kind: 'assets', ids: ['host'], account: 'db' }]
  })
  assert.equal(data.default_account, 'ops')
  assert.equal(data.ranges[0].account, 'db')
  assert.equal(Targets.definitionErrors({ default_account: 'ops,root' }).default_account, 'invalid')
})

test('switching back to inline targets restores the legacy group and account', () => {
  const vm = editor()
  const form = vm.afterGetFormValue({
    id: 'job',
    type: 'adhoc',
    account_mode: 'inherit',
    runas: 'ops',
    target_group: '',
    targets: { groups: [{ name: 'web', assets: ['host'] }] }
  })
  const switchTo = (mode) => {
    form.target_mode = mode
    vm.fieldsMeta.target_mode.on.change([mode], (patch) => Object.assign(form, patch))
  }
  vm.fieldsMeta.account_mode.on.change(['uniform'])
  vm.fieldsMeta.target_group.on.change(['web'])
  switchTo('inventory')
  assert.equal(form.account_mode, 'inventory')
  assert.equal(form.target_group, '')
  vm.fieldsMeta.target_group.on.change(['db'])
  switchTo('inline')
  const saved = vm.cleanFormValue(form)
  assert.equal(saved.target_group, 'web')
  assert.equal(saved.account_mode, 'uniform')
  assert.equal(saved.runas, 'ops')
})

test('job details load the saved preview on demand and discard stale responses', async () => {
  const summary = await component('Inventory/components/TemplateTargetsSummary', {
    TargetsView: {},
    TargetsPreview: {}
  })
  const requests = []
  const vm = {
    ...summary.data(),
    ...summary.methods,
    template: { id: 'job', inventory: 'prod', target_group: 'web' },
    $axios: {
      get: (url) => new Promise((resolve) => requests.push({ url, resolve }))
    }
  }
  assert.equal(vm.showPreview, false)
  vm.togglePreview()
  assert.equal(requests[0].url, '/api/v1/ops/job-templates/job/preview-targets/')
  const refresh = vm.loadPreview()
  requests[1].resolve({ target_group: 'web' })
  await refresh
  requests[0].resolve({ target_group: 'old' })
  await Promise.resolve()
  assert.equal(vm.preview.target_group, 'web')
  assert.equal(vm.loading, false)
  vm.togglePreview()
  assert.equal(requests.length, 2)
})

test('a late preview cannot overwrite a new inventory while its preview is pending', async () => {
  const vm = {
    ...preview.data(),
    ...preview.methods,
    form: {
      getFormValue: () => ({
        target_mode: 'inventory',
        inventory: 'one',
        account_mode: 'inventory'
      })
    },
    $nextTick: (fn) => fn(),
    $watch(_, callback) {
      this.changed = callback
    },
    scheduleLoad() {},
    $axios: { post: () => Promise.resolve({ hosts: ['old'] }) }
  }
  preview.mounted.call(vm)
  const pending = vm.load()
  vm.changed()
  await pending
  assert.equal(vm.preview, null)
  assert.equal(vm.loading, true)
})

test('creating an inventory keeps all additions visible and lets users filter pending accounts', () => {
  const vm = {
    ...rangeEditor.methods,
    modelValue: [], inventory: true, showAllOnAdd: true, pageSize: 10,
    unavailable: new Set(), errors: {}, query: '', refs: {},
    emitRows(rows) { this.modelValue = rows }
  }
  for (const key of ['pendingRows', 'filteredRows', 'visibleRows']) {
    Object.defineProperty(vm, key, { get: rangeEditor.computed[key].bind(vm) })
  }
  vm.addTargets([{ id: 'web', account: 'ops' }, { id: 'db', account: '' }])
  rangeEditor.watch['pendingRows.size'].handler.call(vm, vm.pendingRows.size, 0)
  assert.equal(vm.onlyPending, false)
  assert.equal(vm.visibleRows.length, 2)
  vm.onlyPending = true
  assert.deepEqual(vm.visibleRows.map(item => item.row.ids[0]), ['db'])
  vm.update(1, { account: 'deploy' })
  rangeEditor.watch['pendingRows.size'].handler.call(vm, vm.pendingRows.size, 1)
  assert.equal(vm.visibleRows.length, 2)
  assert.deepEqual(vm.modelValue.map(row => row.account), ['ops', 'deploy'])
})

test('an embedded inventory previews its own unsaved definition and ignores the outer job', async () => {
  const requests = []
  const vm = {
    ...preview.data(), ...preview.methods,
    inventoryDefinition: { ranges: [{ kind: 'assets', ids: ['web'], account: 'ops' }], vars: { env: 'stage' } },
    form: { getFormValue() { assert.fail('the job must not supply inventory targets') } },
    $axios: { async post(url, body) {
      requests.push({ url, body })
      return { total: 1, runnable: 1 }
    } }
  }
  await vm.load()
  assert.deepEqual(requests[0], {
    url: Targets.INVENTORIES_URL + 'preview/',
    body: { definition: Targets.normalizeDefinition(vm.inventoryDefinition) }
  })
  vm.inventoryDefinition.ranges[0].account = 'deploy'
  await vm.load()
  assert.equal(requests[1].body.definition.ranges[0].account, 'deploy')
  assert.equal(requests[0].body.definition.ranges[0].account, 'ops')
  vm.inventoryDefinition.vars = [{ name: 'bad-name' }]
  await vm.load()
  assert.equal(requests.length, 2)
  assert.equal(vm.preview, null)
})

test('each inventory asset needs a saved execution username, including group members', async () => {
  const inventory = await component('Inventory/InventoryCreateUpdate', {
    ...Targets,
    ...credentials,
    GenericCreateUpdateForm: {},
    GenericCreateUpdatePage: {},
    Required: {},
    BindingSelect: {},
    InventoryTargetLink: {},
    TargetsEditor: {}
  })
  const vm = { $t: (key) => key }
  Object.assign(vm, inventory.data.call(vm))
  const check = (value) =>
    vm.fieldsMeta.definition.rules[0].validator({}, value, (error) => error?.message)
  assert.equal(check({ vars: { a: 'b' } }), 'OpsInventory.NoTargets')
  assert.equal(check({ assets: ['host'] }), 'OpsInventory.MissingExecutionAccount')
  assert.equal(
    check({ assets: ['host'], default_account: 'ops' }),
    'OpsInventory.MissingExecutionAccount'
  )
  const ranges = [{ kind: 'assets', ids: ['host'], account: 'ops' }]
  assert.equal(check({ ranges, groups: [{ name: 'db', assets: ['host'] }] }), undefined)
  assert.equal(
    check({ ranges, groups: [{ name: 'db', assets: ['other'] }] }),
    'OpsInventory.MissingExecutionAccount'
  )
  assert.equal(check({ ranges: [{ kind: 'assets', ids: ['host'], account: 'ops' }] }), undefined)
  vm.afterGetFormValue({ id: 'legacy' })
  assert.equal(check({ assets: ['host'] }), 'OpsInventory.MissingExecutionAccount')
})

test('the job list shows the referenced inventory instead of counting inline assets', () => {
  const label = (job) => Targets.templateTargetLabel(job, (key, params) => params?.count || key)
  assert.equal(label({ inventory: { id: 'a', name: 'web' }, assets: [] }), 'web')
  assert.equal(
    label({ targets: { ranges: [{ kind: 'labels' }] }, assets: [] }),
    'OpsInventory.InlineTargets'
  )
  assert.equal(label({ assets: ['db'] }), 1)
  assert.equal(label({ assets: [] }), '-')
})

test('periodic jobs submit only the selected schedule, including legacy mixed values', () => {
  const vm = editor()
  const form = vm.afterGetFormValue({
    ...vm.initial, id: 'job', is_periodic: true, crontab: '30 8 * * *', interval: 6
  })
  assert.equal(vm.fieldsMeta.schedule_preview.el.job, 'job')
  assert.equal(form.schedule_mode, 'cron')
  assert.equal(vm.fieldsMeta.crontab.hidden(form), false)
  assert.equal(vm.fieldsMeta.interval.hidden(form), true)
  assert.equal(vm.cleanFormValue(form).interval, null)
  form.schedule_mode = 'interval'
  assert.equal(vm.fieldsMeta.crontab.hidden(form), true)
  assert.equal(vm.fieldsMeta.interval.hidden(form), false)
  const saved = vm.cleanFormValue(form)
  assert.equal(saved.interval, 6)
  assert.equal(saved.crontab, '')
  assert.equal('schedule_mode' in saved, false)
  assert.equal(vm.afterGetFormValue(saved).schedule_mode, 'interval')
  form.is_periodic = false
  assert.equal(vm.fieldsMeta.schedule_preview.hidden(form), true)
  assert.deepEqual(schedule.schedulePayload(form), { interval: null, crontab: '' })
})

test('the schedule drawer edits the live plan and sends only schedule fields and the edit hash', () => {
  const vm = editor(undefined, {
    overlay: { action: 'update', schedule: '1' }, perms: { isTeam: true }
  })
  const form = vm.afterGetFormValue({
    ...vm.initial, id: 'job', name: 'nightly', edit_hash: 'lock',
    is_periodic: true, crontab: '0 1 * * *', interval: null,
    run_as: { value: 'owner', label: 'Owner' }, owner: { id: 'alice' },
    draft_schedule: { is_periodic: true, crontab: '', interval: 3, run_as: 'system', owner: 'bob' }
  })
  assert.equal(vm.submitMethod, 'patch')
  assert.equal(vm.fields.includes('args'), false)
  assert.ok(vm.fields.includes('code_label'))
  assert.ok(vm.fields.includes('schedule_preview'))
  assert.equal(vm.legacyNotice, 'OpsJobConsole.LegacyPlan')
  assert.equal(form.schedule_mode, 'cron')
  assert.equal(form.crontab, '0 1 * * *')
  form.crontab = '0 5 * * *'
  assert.deepEqual(vm.cleanFormValue(form), {
    edit_hash: 'lock', is_periodic: true, crontab: '0 5 * * *', interval: null,
    run_as: 'owner', owner: 'alice'
  })
  form.is_periodic = false
  assert.deepEqual(vm.cleanFormValue(form), {
    edit_hash: 'lock', is_periodic: false, crontab: '', interval: null
  })
})

test('a schedule change confirms the actual time difference before saving', async () => {
  const vm = editor(undefined, { route: { name: 'JobUpdate', query: { schedule: '1' } } })
  vm.$t = (key, params) => params?.time ?? params ?? key
  const form = vm.afterGetFormValue({
    id: 'job', is_periodic: true, crontab: '0 1 * * *', interval: null,
    code_source: { name: 'deploy', version: 3 }, edit_hash: 'lock'
  })
  assert.equal(form.code_label, 'deploy v3')
  const saves = []
  vm.$axios.patch = (...args) => saves.push(args)
  vm.$confirm = async (message) => {
    assert.deepEqual(message, { before: '01:00', after: '05:00' })
    throw new Error('cancel')
  }
  await vm.saveJob(vm.cleanFormValue(form))
  assert.equal(saves.length, 1)
  form.crontab = '0 5 * * *'
  await assert.rejects(vm.saveJob(vm.cleanFormValue(form)), /cancel/)
  assert.equal(saves.length, 1)
})

test('pause and resume target only the confirmed, saved plan in its workspace', async () => {
  for (const action of ['pause', 'resume']) {
    const vm = editor(undefined, {
      overlay: { action: 'update', schedule: '1' }, perms: { edit: true, isTeam: true }
    })
    const form = vm.afterGetFormValue({
      id: 'job', name: 'Backup', workspace_id: 'team', interval: 6, is_periodic: action === 'pause',
      schedule_paused_reason: action === 'resume' ? 'paused' : '', schedule_hash: 'reviewed',
      run_as: { value: 'owner' }, owner: { id: 'bob', name: 'Bob' },
      draft_schedule: { is_periodic: true, interval: 12 }
    })
    const requests = []
    const button = vm.moreButtons[0]
    assert.equal(button.title, action === 'pause' ? 'OpsJobConsole.PauseSchedule' : 'OpsJobConsole.ResumeSchedule')
    vm.$refs = { form: { hasUnsavedChanges: () => true } }
    vm.$axios.post = async (...args) => requests.push(args)
    vm.submitWith = extra => vm.saveJob(vm.cleanFormValue({ ...form, ...extra }))
    vm.$message = { warning: message => message }
    assert.equal(button.disabledReason(), 'SettingsForm.Unsaved')
    assert.equal(button.callback(), 'SettingsForm.Unsaved')
    vm.$refs.form.hasUnsavedChanges = () => false
    assert.equal(button.disabledReason(), '')
    vm.$confirm = async () => { throw new Error('cancel') }
    await assert.rejects(button.callback(), /cancel/)
    assert.equal(requests.length, 0)
    vm.$confirm = async (label, title) => {
      assert.equal(title, button.title)
      assert.equal(label, 'Backup · 6 Hour · OpsWorkspace.JobOwner · Bob')
      form.schedule_hash = 'changed'
    }
    assert.deepEqual(await button.callback(), { id: 'job', name: 'Backup' })
    assert.deepEqual(requests, [
      ['/api/v1/ops/job-templates/job/' + action + '-schedule/', { schedule_hash: 'reviewed' }, rowRequest('team')]
    ])
    vm.$nextTick = async () => {}
    await vm.onSaveConflict({ code: 'schedule_conflict' })
    assert.equal(button.hidden(), true)
  }
})

test('resuming a Shanghai cron in UTC confirms the saved occurrence on both dates', async t => {
  t.mock.method(Intl.DateTimeFormat.prototype, 'resolvedOptions', () => ({ timeZone: 'UTC' }))
  const vm = editor(undefined, { overlay: { action: 'update', schedule: '1' }, perms: { edit: true } })
  vm.$i18n = { locale: 'zh' }
  vm.$t = (key, args) => args?.time ?? key
  const form = vm.afterGetFormValue({
    id: 'job', name: 'Backup', workspace_id: 'team', is_periodic: false, crontab: '17 3 * * *',
    schedule_paused_reason: 'paused', schedule_hash: 'saved', schedule_timezone: 'Asia/Shanghai'
  })
  vm.$axios.patch = async () => {}
  vm.$confirm = () => assert.fail('an unchanged timezone should not trigger a change warning')
  await vm.saveJob(vm.cleanFormValue(form))
  form.crontab = '0 8 * * *'
  const requests = []
  vm.$axios.post = async (...args) => {
    requests.push(args)
    return { next_run: '2026-12-31T19:17:00Z', timezone: 'Asia/Shanghai' }
  }
  vm.$confirm = async (message, title, options) => {
    assert.equal(requests.length, 1)
    assert.equal(options.confirmButtonText, 'Resume')
    const html = await renderToString(message)
    assert.match(html, /Backup.*03:17.*NextExecution/)
    assert.equal(html.split('Asia/Shanghai').length - 1, 1)
    assert.match(html, /2027年1月1日 03:17 Asia\/Shanghai/)
    assert.match(html, /2026年12月31日 19:17 UTC/)
  }
  await vm.saveJob({ toggle_schedule: true })
  assert.deepEqual(requests, [
    [vm.url + 'preview-schedule/', { job: 'job', crontab: '17 3 * * *', interval: null }, rowRequest('team')],
    [vm.url + 'job/resume-schedule/', { schedule_hash: 'saved' }, rowRequest('team')]
  ])
})

test('same-zone resume shows one occurrence and keeps the team identity on cancel', async t => {
  t.mock.method(Intl.DateTimeFormat.prototype, 'resolvedOptions', () => ({ timeZone: 'UTC' }))
  const vm = editor(undefined, {
    overlay: { action: 'update', schedule: '1' }, perms: { edit: true, isTeam: true }
  })
  vm.$i18n = { locale: 'zh' }
  vm.afterGetFormValue({
    id: 'job', name: 'Backup', workspace_id: 'team', crontab: '17 3 * * 1-5',
    schedule_paused_reason: 'paused', schedule_timezone: 'UTC',
    run_as: { value: 'owner' }, owner: { id: 'bob', name: 'Bob' }
  })
  vm.$axios.post = async url => {
    assert.equal(url, vm.url + 'preview-schedule/')
    return { next_run: '2027-01-01T03:17:00Z', timezone: 'UTC' }
  }
  vm.$confirm = async message => {
    const html = await renderToString(message)
    assert.match(html, /Backup.*17 3 \* \* 1-5 · OpsWorkspace.JobOwner · Bob/)
    assert.match(html, /03:17 UTC/)
    assert.doesNotMatch(html, /OpsJobConsole.LocalTime/)
    throw new Error('cancel')
  }
  await assert.rejects(vm.saveJob({ toggle_schedule: true }), /cancel/)
})

test('a manual plan or a viewer cannot pause or resume a schedule', () => {
  for (const edit of [true, false]) {
    const vm = editor(undefined, { overlay: { action: 'update', schedule: '1' }, perms: { edit } })
    vm.afterGetFormValue({ id: 'job', interval: 6, is_periodic: !edit })
    assert.equal(vm.moreButtons.some(button => !button.hidden()), false)
  }
})

test('a paused plan is still configured on the schedule route', () => {
  const vm = editor(undefined, { route: { name: 'JobUpdate', query: { schedule: '1' } } })
  const form = vm.afterGetFormValue({
    ...vm.initial, id: 'job', is_periodic: false, crontab: '', interval: 2,
    schedule_paused_reason: 'Paused', edit_hash: 'lock', draft_schedule: { is_periodic: false }
  })
  assert.equal(form.is_periodic, true)
  assert.equal(form.schedule_mode, 'interval')
  assert.equal(vm.fieldsMeta.is_periodic.helpText, 'OpsJobConsole.PausedPlanHelp')
  assert.deepEqual(vm.cleanFormValue(form), {
    edit_hash: 'lock', is_periodic: true, crontab: '', interval: 2
  })
})

test('job changes apply a previous draft explicitly without changing the schedule', async () => {
  const vm = editor(undefined, { overlay: { action: 'update' }, perms: { isTeam: true } })
  const form = vm.afterGetFormValue({
    ...vm.initial, id: 'job', name: 'nightly', edit_hash: 'lock', owner: 'alice', run_as: 'owner',
    is_periodic: true, crontab: '0 1 * * *', interval: null,
    has_unpublished_changes: true, draft_schedule: { is_periodic: false },
    latest_revision: { version: 2 }, schedule_hash: 'hash', code_source: { name: 'deploy' }
  })
  assert.ok(vm.fields.some(([, fields]) => fields.includes('is_periodic')))
  assert.equal(vm.fieldsMeta.is_periodic.hidden(form), true)
  assert.equal(form.is_periodic, true)
  assert.equal(vm.legacyNotice, 'OpsJobConsole.LegacyDraft')
  const values = vm.cleanFormValue({ ...form, confirm_after_save: true })
  assert.equal(values.publish_after_save, true)
  for (const name of ['draft_schedule', 'is_periodic', 'crontab', 'interval', 'owner', 'run_as', 'periodic_variable', 'code_source', 'schedule_hash', 'latest_revision', 'has_unpublished_changes']) {
    assert.equal(name in values, false, name)
  }
  assert.equal(values.edit_hash, 'lock')
  const saves = []
  vm.$axios.patch = (...args) => saves.push(args)
  vm.$confirm = async () => { throw new Error('cancel') }
  await assert.rejects(vm.performSubmit.call(vm, values), /cancel/)
  assert.equal(saves.length, 0)
  vm.$confirm = async () => {}
  await vm.performSubmit.call(vm, values, { inline: true })
  assert.deepEqual(saves, [['/api/v1/ops/job-templates/job/', values, { inline: true }]])
  let run
  vm.startSavedJob = (...args) => { run = args }
  vm.openExecutionLog({ id: 'job', latest_revision: { version: 3 }, workspace_id: 'team' })
  assert.deepEqual(run, ['job', { revision: 3 }, undefined, 'team'])
})

test('a paused job allows runtime parameters until the schedule is resumed', () => {
  const vm = editor(undefined, { overlay: { action: 'update' } })
  const form = vm.afterGetFormValue({
    ...vm.initial, id: 'job', edit_hash: 'lock', is_periodic: false, schedule_paused_reason: 'Paused'
  })
  assert.equal(form.is_periodic, false)
  const payload = vm.cleanFormValue(form)
  assert.equal('is_periodic' in payload, false)
  assert.equal('schedule_paused_reason' in payload, false)
  assert.equal('publish_after_save' in payload, false)
})

test('scheduled identities are only shown when the job is periodic', () => {
  const vm = editor()
  for (const field of ['owner', 'run_as']) {
    assert.equal(vm.fieldsMeta[field].hidden({ is_periodic: false }), true)
    assert.equal(vm.fieldsMeta[field].hidden({ is_periodic: true }), false)
  }
})

test('the script shortcut opens a reference without requiring a preselected script', async () => {
  const vm = editor()
  vm.$context = { get: () => ({ type: 'script', scheduled: '1' }) }
  await job.mounted.call(vm)
  const form = vm.afterGetFormValue(vm.initial)
  assert.equal(form.type, 'adhoc')
  assert.equal(form.execution_source, 'project')
  assert.equal(form.is_periodic, true)
  assert.equal(vm.fieldsMeta.playbook_entry.hidden({ type: 'playbook' }), true)
  assert.equal(vm.fieldsMeta.playbook_entry.hidden({ execution_source: 'project', project: 'p' }), false)
})

test('the job form reveals saved configuration and folds unused options', () => {
  const vm = editor()
  const folded = (field) => vm.fields.find(([, names]) => names.includes(field))[2].collapsed
  vm.afterGetFormValue(vm.initial)
  for (const name of ['variable', 'timeout', 'comment']) {
    assert.equal(folded(name), true, name)
  }
  vm.afterGetFormValue({
    id: 'job',
    type: 'adhoc',
    inventory: 'prod',
    account_mode: 'inventory',
    inventory_revision: 3,
    credentials: ['credential'],
    run_options: { limit: ['web'] }
  })
  for (const name of ['references', 'timeout']) {
    assert.equal(folded(name), false, name)
  }
  assert.equal(folded('comment'), false)
  assert.equal(folded('variable'), false)
  const form = vm.afterGetFormValue({ id: 'job', type: 'adhoc', timeout: -1, comment: 'note' })
  assert.equal(folded('timeout'), false)
  assert.equal(folded('comment'), false)
  assert.equal(vm.cleanFormValue(form).comment, 'note')
  assert.equal(vm.fields.some(([title]) => title === 'Other'), false)
  assert.ok(vm.fields.find(([title]) => title === 'Advanced')[1].includes('comment'))
  for (const name of ['variable', 'variable_sets', 'credentials', 'inventory_credentials']) {
    vm.afterGetFormValue({ ...vm.initial, [name]: [{ id: 'configured' }] })
    assert.equal(folded('input_bindings'), false, name)
    assert.equal(folded('comment'), true)
  }
})

test('unified rows preserve legacy groups, filters, and account priority', () => {
  const model = Targets.normalizeDefinition({
    assets: ['a'],
    nodes: ['n'],
    ranges: [
      { kind: 'labels', ids: ['db'], account: 'dba' },
      { kind: 'assets', ids: ['d'], account: 'root' }
    ],
    groups: [
      { name: 'empty', vars: { count: 0 } },
      {
        name: 'web',
        assets: ['b'],
        nodes: ['w'],
        selector: { labels: ['prod'], platforms: [1] },
        vars: { ssl: true }
      }
    ],
    vars: { port: '80' }
  })
  for (const inventory of [false, true]) {
    const state = rows.targetState(model, inventory)
    assert.deepEqual(
      state.rows.map((r) => r.kind),
      ['assets', 'nodes', 'labels', 'assets', 'assets', 'assets', 'nodes', 'selector']
    )
    assert.equal(state.grouped, true)
    assert.deepEqual(rows.targetDefinition(state).value, model)
    state.rows[0].ids = ['a', 'c']
    assert.deepEqual(rows.targetDefinition(state).value, { ...model, assets: ['a', 'c'] })
    state.grouped = false
    const flat = rows.targetDefinition(state).value
    assert.deepEqual(flat.groups, [])
    assert.deepEqual(flat.assets, ['a', 'c', 'b'])
    assert.deepEqual(flat.nodes, ['n', 'w'])
    assert.deepEqual(flat.ranges.at(-1).selector, { labels: ['prod'], platforms: [1] })
    state.grouped = true
    assert.deepEqual(rows.targetDefinition(state).value.groups, model.groups)
  }
})

test('new inventories start empty and merge groups without combining filters', () => {
  const state = rows.targetState({}, true)
  assert.equal(state.grouped, false)
  assert.equal(state.rows.length, 0)
  assert.deepEqual(rows.targetDefinition(state).value, Targets.emptyDefinition())
  state.grouped = true
  state.rows = [
    rows.newTarget({ kind: 'nodes', ids: ['n'], group: ' web ', account: 'ops' }),
    rows.newTarget({
      kind: 'selector',
      selector: { labels: ['db'], platforms: ['2'] },
      group: 'web'
    }),
    rows.newTarget({ kind: 'selector', selector: { labels: ['prod'] }, group: 'web' }),
    rows.newTarget({ ids: ['b'] })
  ]
  rows.setGroupVariables(state.rows, 'web', [{ name: 'port', value: 80 }])
  const { value } = rows.targetDefinition(state)
  assert.deepEqual(value.groups, [{ ...Targets.emptyGroup('web'), vars: { port: 80 } }])
  assert.deepEqual(
    value.ranges.map((row) => row.group),
    ['web', 'web', 'web', undefined]
  )
  assert.deepEqual(value.ranges[1].selector, { labels: ['db'], platforms: [2] })
  assert.equal(Targets.definitionSummary(value).selectors, 2)
  assert.deepEqual(Targets.definitionErrors(value), {})
  assert.deepEqual(rows.targetDefinition(rows.targetState(value, true)).value, value)
  assert.match(Targets.definitionLines(value, {}).join(' '), /labels: db .*platforms: 2 @web/)
  assert.equal(Targets.invalidRanges([{ kind: 'selector', selector: {} }]), true)
  assert.equal(
    Targets.invalidRanges([{ kind: 'selector', selector: { nodes: ['a'] }, account: 'ops' }], true),
    true
  )
  assert.equal(Targets.invalidRanges([{ kind: 'nodes', ids: ['n'], group: 'all' }]), true)
})

test('node and label names suggest optional, editable, valid group names', () => {
  assert.equal(rows.groupSuggestion('/Prod/web-app'), 'web_app')
  assert.equal(rows.groupSuggestion('role:database'), 'database')
  assert.equal(rows.groupSuggestion('生产环境'), '')
  for (const value of ['123', 'all', 'ungrouped', 'a'.repeat(100), 'Région 1']) {
    assert.equal(Targets.groupNameError(rows.groupSuggestion(value)), '')
  }
})

test('matching order stays in the picker, including when cloning legacy inventories', async () => {
  const form = await component('Inventory/InventoryCreateUpdate', {
    ...Targets,
    ...credentials,
    GenericCreateUpdateForm: {},
    GenericCreateUpdatePage: {},
    Required: {},
    BindingSelect: {},
    InventoryTargetLink: {},
    TargetsEditor: {}
  })
  const vm = { $t: (key) => key, variablesId: 'inventory-vars-test' }
  Object.assign(vm, form.data.call(vm))
  const loaded = vm.afterGetFormValue({
    id: 'test',
    definition: {
      default_account: 'deploy',
      ranges: [{ kind: 'assets', ids: ['web'], account: 'deploy' }]
    }
  })
  const clean = vm.cleanFormValue(loaded)
  assert.equal('default_account' in clean, false)
  assert.equal('default_account' in clean.definition, false)
  assert.deepEqual(vm.fields[0][1], ['name'])
  assert.deepEqual(vm.fields[1][1], ['definition'])
  assert.equal(vm.fieldsMeta.definition.el.inventory, true)
  assert.equal(vm.fieldsMeta.definition.label, 'Assets')
  assert.equal(vm.fieldsMeta.definition.attrs?.labelWidth, undefined)
  assert.equal(vm.fieldsMeta.definition.el.inventoryDialog, true)
  assert.equal(vm.fieldsMeta.definition.el.variablesTarget, '#inventory-vars-test')
  assert.deepEqual(vm.fields, [
    ['Basic', ['name']],
    ['OpsInventory.ExecutionTargets', ['definition']],
    ['OpsInventory.VariableSettings', ['references', 'target_variables']],
    ['Other', ['comment']]
  ])
  assert.equal(vm.fieldsMeta.references.label, 'OpsVariableSet.Reference')
  assert.equal(vm.fieldsMeta.target_variables.label, 'OpsInventory.EnvironmentCredentials')
  assert.deepEqual(clean.definition.ranges, [{ kind: 'assets', ids: ['web'], account: 'deploy' }])
  const cloned = vm.afterGetFormValue({
    definition: { ...loaded.definition, groups: [{ name: 'web', vars: { port: 80 } }] }
  })
  assert.ok(vm.fields.every(([, , options]) => !options?.collapsed))
  const saved = vm.cleanFormValue({ ...cloned, target_variables: '' })
  assert.equal('target_variables' in saved, false)
  assert.deepEqual(saved.definition.groups[0].vars, { port: 80 })
})

test('inventory edits expose only settings and never resubmit targets or accounts', async () => {
  const InventoryTargetLink = await component('Inventory/components/InventoryTargetLink', { Drawer: {} })
  const form = await component('Inventory/InventoryCreateUpdate', {
    ...Targets,
    ...credentials,
    GenericCreateUpdateForm: {},
    GenericCreateUpdatePage: {},
    Required: {},
    BindingSelect: {},
    InventoryTargetLink,
    TargetsEditor: {}
  })
  function settings(action, route, embedded = false) {
    const vm = {
      embedded,
      $route: { name: route },
      $context: { getScope: () => ({ action }) },
      $t: (key) => key
    }
    return Object.assign(vm, form.data.call(vm))
  }
  const original = {
    id: 'inv',
    name: 'old',
    comment: 'draft',
    variable_sets: ['one'],
    credentials: ['cred'],
    definition: {
      ranges: [{ kind: 'assets', ids: ['a'], account: 'root', group: 'web' }],
      nodes: ['node'],
      default_account: 'ops',
      groups: [{ name: 'web', assets: ['b'], vars: { port: 80 } }],
      vars: { env: 'test' }
    }
  }
  for (const vm of [settings('update', 'InventoryList'), settings(null, 'InventoryUpdate')]) {
    assert.equal(vm.url, Targets.INVENTORIES_URL)
    assert.deepEqual(vm.fields, [
      ['Basic', ['name']],
      ['OpsInventory.ExecutionTargets', ['target_link']],
      ['OpsInventory.VariableSettings', ['references', 'definition']],
      ['Other', ['comment']]
    ])
    const field = vm.fieldsMeta.definition
    assert.equal(field.el.variablesOnly, true)
    assert.equal(field.el.inventoryDialog, undefined)
    const loaded = vm.afterGetFormValue(original)
    const link = vm.fieldsMeta.target_link.component
    const { drawerContext } = link.computed.detailProps.call({ modelValue: loaded.target_link })
    assert.equal(drawerContext.action, 'detail')
    assert.equal(drawerContext.routeName, 'InventoryDetail')
    assert.equal(drawerContext.query.tab, 'InventoryTargetsTab')
    assert.equal(drawerContext.id, original.id)
    assert.equal(drawerContext.params.id, original.id)
    assert.deepEqual(loaded.definition, {
      vars: { env: 'test' }, groups: [{ name: 'web', vars: { port: 80 } }]
    })
    const validate = (value) => field.rules[0].validator({}, value, (error) => error?.message)
    assert.equal(validate(loaded.definition), undefined)
    assert.equal(validate({ vars: [{ name: 'bad-name' }] }), 'OpsVariableSet.FixVariables')
    const saved = vm.cleanFormValue({
      ...loaded,
      name: 'new',
      definition: { ...original.definition, vars: { env: 'prod' } }
    })
    assert.deepEqual(saved, {
      name: 'new', comment: 'draft', variable_sets: ['one'], credentials: ['cred'],
      definition: { vars: { env: 'prod' }, groups: [{ name: 'web', vars: { port: 80 } }] }
    })
  }
  for (const vm of [settings('clone', 'InventoryList'), settings('update', 'JobUpdate', true)]) {
    assert.equal(vm.fields[1][0], 'OpsInventory.ExecutionTargets')
    assert.equal(vm.fieldsMeta.definition.label, 'Assets')
    assert.equal(vm.fieldsMeta.definition.el.inventoryDialog, true)
    assert.deepEqual(vm.afterGetFormValue(original).definition.ranges, original.definition.ranges)
  }
})

test('account priority applies once per new batch and leaves earlier overrides alone', async () => {
  const vm = targetSelection(['old'])
  const calls = []
  const added = []
  vm.$emit = (event, batch) => {
    assert.equal(event, 'confirm')
    added.push(...batch)
    vm.excludeIds.push(...batch.map((a) => a.id))
  }
  vm.$axios = {
    post: async (url, data) => {
      calls.push([url, data])
      return { accounts: { web: data.accounts[0], db: 'ops', other: '', extra: data.accounts[0] } }
    }
  }
  vm.setOrder(['root', ' ops ', 'root', ''])
  await vm.confirm(['old', 'web', 'db', 'db', 'other', 'off'], [{ id: 'off', is_active: false }])
  assert.deepEqual(calls, [
    [
      Targets.INVENTORIES_URL + 'match-accounts/',
      {
        assets: ['web', 'db', 'other'],
        accounts: ['root', 'ops']
      }
    ]
  ])
  assert.equal(vm.selecting, false)
  assert.deepEqual(
    added.map((a) => a.account),
    ['root', 'ops', '']
  )
  added[2].account = 'manual'
  vm.setOrder(['ops', 'root'])
  assert.equal(calls.length, 1)
  await vm.confirm(['web', 'other', 'extra'], [])
  assert.deepEqual(calls[1][1], { assets: ['extra'], accounts: ['ops', 'root'] })
  assert.deepEqual(
    added.map((a) => a.account),
    ['root', 'ops', 'manual', 'ops']
  )
  assert.deepEqual(added[3], { id: 'extra', name: 'extra', address: '', account: 'ops' })
})

test('an empty account order inserts blank editable rows without requesting a match', async () => {
  const vm = targetSelection()
  const events = []
  vm.$emit = (...args) => events.push(args)
  await vm.confirm(['a'], [{ id: 'a', name: 'web' }])
  assert.deepEqual(events, [['confirm', [{ id: 'a', name: 'web', address: '', account: '' }]]])
  assert.equal(vm.selecting, false)
})

test('automatic choices can run alone or after preferred usernames and fill only new rows', async () => {
  const vm = targetSelection(['old'])
  const calls = []
  const batches = []
  vm.$emit = (_, batch) => batches.push(batch)
  vm.$axios = { post: async (_, data) => {
    calls.push(data)
    return { accounts: { a: 'ops', b: '' } }
  } }
  assert.equal(vm.fallback, 'manual')
  vm.fallback = 'first_privileged'
  await vm.confirm(['old', 'a', 'b'], [])
  assert.deepEqual(calls[0], { assets: ['a', 'b'], accounts: [], fallback: 'first_privileged' })
  assert.deepEqual(batches[0].map(row => row.account), ['ops', ''])
  vm.setOrder(['deploy'])
  vm.fallback = 'first_available'
  await vm.confirm(['b'], [])
  assert.deepEqual(calls[1], { assets: ['b'], accounts: ['deploy'], fallback: 'first_available' })
  assert.equal(batches[0][0].account, 'ops')
})

test('failed matching keeps the selection for retry and never inserts a partial batch', async () => {
  const vm = targetSelection()
  const events = []
  vm.$emit = (...args) => events.push(args)
  vm.setOrder(['ops'])
  const rows = [{ id: 'a', name: 'web' }]
  vm.$axios = {
    post: async () => {
      throw new Error('offline')
    }
  }
  await assert.rejects(vm.confirm(['a'], rows), /offline/)
  assert.deepEqual(vm.retry, { ids: ['a'], rows })
  assert.equal(vm.selecting, true)
  assert.equal(vm.resolving, false)
  assert.deepEqual(events, [])
  vm.$axios.post = async () => ({ accounts: { a: 'ops' } })
  await vm.confirm(vm.retry.ids, vm.retry.rows)
  assert.equal(events.length, 1)
  assert.equal(events[0][1][0].account, 'ops')
})

test('invalid priority entries cannot trigger a selection and clearing the field resets validation', () => {
  const vm = targetSelection()
  vm.setOrder(['x'.repeat(129)])
  assert.equal(vm.invalidOrder, true)
  vm.setOrder([])
  assert.equal(vm.invalidOrder, false)
})

test('pending targets include missing, unavailable and invalid rows and keep their original indices', () => {
  const vm = {
    ...rangeEditor.methods,
    inventory: true,
    query: '',
    onlyPending: false,
    paths: [],
    errors: {},
    unavailable: new Set(['b']),
    page: 1,
    pageSize: 10,
    modelValue: rows.appendAssets(
      [],
      ['a', 'b', 'c'],
      [
        { id: 'a', name: 'Alpha', address: '10.0.0.1', account: 'deploy' },
        { id: 'b', name: 'Beta', account: 'ops' },
        { id: 'c', name: 'Cache' }
      ]
    )
  }
  for (const key of ['filteredRows', 'visibleRows', 'pendingRows']) {
    Object.defineProperty(vm, key, { get: rangeEditor.computed[key].bind(vm) })
  }
  for (const query of ['ALP', ' 10.0.0.1 ', 'DEPLOY']) {
    vm.query = query
    assert.deepEqual(
      vm.visibleRows.map((item) => item.index),
      [0]
    )
  }
  const pending = rangeEditor.watch['pendingRows.size']
  assert.equal(pending.immediate, true)
  vm.page = 3
  pending.handler.call(vm, vm.pendingRows.size)
  assert.equal(vm.onlyPending, true)
  assert.equal(vm.page, 1)
  assert.equal(vm.query, '')
  assert.deepEqual(vm.visibleRows.map(({ index }) => index), [1, 2])
  vm.query = 'ops'
  assert.deepEqual(vm.visibleRows.map(({ index }) => index), [1])
  vm.query = ''
  vm.modelValue[2].account = 'root'
  assert.deepEqual(vm.visibleRows.map(({ index }) => index), [1])
  vm.errors = { 'ranges.0': 'invalid' }
  assert.deepEqual(vm.visibleRows.map(({ index }) => index), [0, 1])
  vm.unavailable.clear()
  vm.errors = {}
  pending.handler.call(vm, vm.pendingRows.size, 1)
  assert.equal(vm.onlyPending, false)
  assert.deepEqual(vm.visibleRows.map(({ index }) => index), [0, 1, 2])
  vm.unavailable.add('a')
  pending.handler.call(vm, vm.pendingRows.size, 0)
  assert.equal(vm.onlyPending, true)
  vm.onlyPending = false
  vm.unavailable.add('b')
  pending.handler.call(vm, vm.pendingRows.size, 1)
  assert.equal(vm.onlyPending, false)
})

test('account options load on demand and ignore late responses after the asset changes', async () => {
  const select = await component('ExecutionTargets/ExecutionAccountSelect', { ...Targets })
  const calls = []
  const vm = {
    ...select.data(),
    ...select.methods,
    assetId: 'web',
    $axios: {
      post: (url, data, { signal }) =>
        new Promise((resolve, reject) => calls.push({ url, data, signal, resolve, reject }))
    }
  }
  assert.equal(calls.length, 0)
  const first = vm.onVisibilityChange(true)
  assert.equal(calls[0].url, Targets.INVENTORIES_URL + 'account-options/')
  assert.deepEqual(calls[0].data, { asset: 'web' })
  vm.assetId = 'db'
  select.watch.assetId.call(vm)
  assert.equal(calls[0].signal.aborted, true)
  const second = vm.onVisibilityChange(true)
  calls[1].resolve({ accounts: ['ops', 'root'] })
  await second
  calls[0].resolve({ accounts: ['stale'] })
  await first
  assert.deepEqual(vm.accounts, ['ops', 'root'])
  await vm.onVisibilityChange(false)
  const third = vm.onVisibilityChange(true)
  calls[2].reject(new Error('offline'))
  await third
  assert.equal(vm.failed, true)
  const retry = vm.onVisibilityChange(true)
  calls[3].resolve({ accounts: [] })
  await retry
  assert.equal(vm.failed, false)
  assert.deepEqual(vm.accounts, [])
  const last = vm.onVisibilityChange(true)
  select.beforeUnmount.call(vm)
  assert.equal(calls[4].signal.aborted, true)
  calls[4].resolve({ accounts: ['ignored'] })
  await last
  assert.deepEqual(vm.accounts, [])
})

test('unmounting while matching prevents a late response from adding assets', async () => {
  const vm = targetSelection()
  let finish
  vm.$axios = {
    post: (_, data, config) =>
      new Promise((resolve) => {
        finish = () => {
          assert.equal(config.signal.aborted, true)
          resolve({ accounts: { web: 'ops' } })
        }
      })
  }
  vm.setOrder(['ops'])
  const events = []
  vm.$emit = (...args) => events.push(args)
  const pending = vm.confirm(['web'], [])
  selection.beforeUnmount.call(vm)
  finish()
  await pending
  assert.equal(vm.resolving, false)
  assert.deepEqual(events, [])
})

test('account warnings follow the latest assignments and ignore group changes', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const model = ref([{ id: 'a', account: 'ops', group: 'dev' }])
  const calls = []
  const axios = {
    post: (url, data, { signal }) =>
      new Promise((resolve) => calls.push({ url, data, signal, resolve }))
  }
  let warnings
  const stop = watchAccounts(
    axios,
    () => model.value.map(({ id, account }) => ({ id, account })),
    (ids) => {
      warnings = [...ids]
    }
  )
  t.mock.timers.tick(350)
  assert.equal(calls[0].url, Targets.INVENTORIES_URL + 'check-accounts/')
  assert.deepEqual(calls[0].data, { targets: [{ id: 'a', account: 'ops' }] })
  model.value = [{ ...model.value[0], group: 'prod' }]
  await nextTick()
  t.mock.timers.tick(350)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].signal.aborted, false)
  model.value[0].account = 'root'
  await nextTick()
  assert.equal(calls[0].signal.aborted, true)
  t.mock.timers.tick(350)
  calls[1].resolve({ unavailable: ['a'] })
  await nextTick()
  calls[0].resolve({ unavailable: [] })
  await nextTick()
  assert.deepEqual(warnings, ['a'])
  model.value.push({ id: 'b', account: 'ops' })
  await nextTick()
  assert.deepEqual(warnings, ['a'])
  model.value[0].account = 'ops'
  await nextTick()
  assert.deepEqual(warnings, [])
  model.value = []
  await nextTick()
  t.mock.timers.tick(350)
  assert.deepEqual(warnings, [])
  assert.equal(calls.length, 2)
  stop()
})

test('inventory details separate execution targets from basic settings and versions', async () => {
  const info = await component('Inventory/InventoryDetail/InventoryInfo', {
    ActionPanel: {}, AutoDetailCard: {}, IBox: {}, TwoCol: {},
    BindingsSummary: {}, UsedBy: {}, TargetsView: {}
  })
  const page = await component('Inventory/InventoryDetail/index', {
    GenericDetailPage: {}, InventoryInfo: info, InventoryTargetsTab: {},
    RevisionHeadingActions: {}, Revisions: {}, deleteFrom: () => {}
  })
  const { config } = page.data.call({
    $store: { getters: { 'opsWorkspace/perms': { edit: false } } },
    $t: (key) => key
  })
  assert.equal(config.activeMenu, 'InventoryInfo')
  assert.deepEqual(config.submenu.map(({ name }) => name), ['InventoryInfo', 'InventoryTargetsTab', 'Revisions'])
  assert.equal(config.submenu[1].title, 'OpsInventory.ExecutionTargets')
  assert.ok(page.components[config.submenu[1].name])
  const definition = {
    ranges: [{ kind: 'assets', ids: ['a'], account: 'ops' }],
    groups: [{ name: 'web', assets: ['a'], vars: { port: 80 } }, { name: 'empty' }],
    vars: { env: 'prod' }
  }
  assert.deepEqual(info.computed.variables.call({ object: { definition } }), {
    vars: { env: 'prod' }, groups: [{ name: 'web', vars: { port: 80 } }]
  })
  assert.equal(info.computed.variables.call({ object: {} }), null)
})

test('inventory targets tab waits for expansion and discards a stale host preview', async () => {
  const detail = await component('Inventory/InventoryDetail/InventoryTargetsTab', {
    IBox: {},
    TargetsPreview: {},
    InventoryTargets: {}
  })
  const calls = []
  const vm = {
    ...detail.methods,
    ...detail.data(),
    object: { id: 'a' },
    $axios: { get: (url, config) => new Promise((resolve) => calls.push({ url, config, resolve })) }
  }
  await vm.loadPreview()
  assert.equal(calls.length, 0)
  vm.showPreview = true
  const draft = vm.loadPreview()
  vm.previewOf = 'latest'
  const latest = vm.loadPreview()
  assert.equal(calls[0].url, '/api/v1/ops/inventories/a/preview/')
  assert.equal(calls[0].config.signal.aborted, true)
  assert.equal(calls[1].config.params.revision, 'latest')
  calls[1].resolve({ count: 2 })
  await latest
  calls[0].resolve({ count: 1 })
  await draft
  assert.equal(vm.preview.count, 2)
  vm.showPreview = false
  await vm.loadPreview()
  assert.equal(vm.preview, null)
  assert.equal(calls.length, 2)
})

const accountDialog = await component('Inventory/components/InventoryTargetDialog', {
  ...rows, Dialog: {}, TargetRanges: rangeEditor, TemplateTargetsPreview: {}
})

function review(modelValue, state = null) {
  const vm = { ...accountDialog.data(), modelValue, state }
  for (const [key, getter] of Object.entries(accountDialog.computed)) {
    Object.defineProperty(vm, key, { get: getter.bind(vm) })
  }
  return vm
}

test('execution targets filter all assets by overlapping, empty and legacy groups for readers', async () => {
  const panel = await component('Inventory/InventoryDetail/InventoryTargets', {
    ...Targets,
    ...rows,
    InventoryTargetDialog: accountDialog,
    InventoryGroups: {},
    ExecutionTargetPicker: {}
  })
  const vm = {
    ...panel.data(),
    ...panel.methods,
    opsRevisionCanEdit: () => false,
    object: {
      definition: {
        ranges: [
          { kind: 'assets', ids: ['a', 'b'], account: 'ops' },
          { kind: 'assets', ids: ['c'], group: 'old', account: 'deploy' }
        ],
        groups: [
          { name: 'web', assets: ['a', 'b'] },
          { name: 'db', assets: ['a'] },
          { name: 'empty', assets: [] }
        ]
      }
    }
  }
  for (const [key, get] of Object.entries(panel.computed)) {
    Object.defineProperty(vm, key, { get: get.bind(vm) })
  }
  assert.equal(vm.canEdit, false)
  assert.deepEqual([...vm.groups].map(([name, members]) => [name, members.length]), [
    ['web', 2], ['db', 1], ['empty', 0], ['old', 1]
  ])
  assert.deepEqual(vm.pageRows.map(row => row.ids[0]), ['a', 'b', 'c'])
  vm.selectedGroup = 'db'
  assert.deepEqual(vm.pageRows.map(row => [row.ids[0], row.account]), [['a', 'ops']])
  vm.selectedGroup = 'empty'
  assert.deepEqual(vm.pageRows, [])
  vm.selectedGroup = 'old'
  assert.equal(vm.pageRows[0].account, 'deploy')
  vm.page = 3
  panel.watch.groups.call(vm, new Map())
  panel.watch.selectedGroup.call(vm)
  assert.equal(vm.selectedGroup, null)
  assert.equal(vm.page, 1)
  assert.equal(vm.pageRows.length, 3)
})

test('detail changes submit only membership deltas and refresh the draft', async () => {
  const panel = await component('Inventory/InventoryDetail/InventoryTargets', {
    ...Targets,
    ...rows,
    InventoryTargetDialog: accountDialog,
    InventoryGroups: {},
    ExecutionTargetPicker: {}
  })
  const calls = []
  const vm = {
    ...panel.methods,
    ...panel.data(),
    canEdit: true,
    url: '/inv/',
    rows: [{ ids: ['b'], account: 'keep' }],
    groups: new Map(),
    size: 10,
    $t: (key) => key,
    $confirm: async () => {},
    source: {},
    opsReloadObject: async () => calls.push('reload'),
    $axios: { post: async (url, data) => calls.push([url, data]) }
  }
  for (const key of ['existingIds', 'filteredRows', 'pageRows']) {
    Object.defineProperty(vm, key, { get: panel.computed[key].bind(vm) })
  }
  vm.canEdit = false
  vm.stage([{ id: 'a', name: 'web', account: 'ops' }])
  assert.equal(vm.additions, null)
  vm.canEdit = true
  vm.stage([{ id: 'a', name: 'web', account: '' }, { id: 'b', account: 'overwrite' }])
  assert.deepEqual(vm.additions.map(row => row.ids[0]), ['a'])
  assert.deepEqual(vm.pageRows, [{ ids: ['b'], account: 'keep' }])
  assert.equal(review(vm.additions).canConfirm, false)
  vm.discard()
  assert.equal(vm.additions, null)
  assert.deepEqual(calls, [])

  vm.stage([{ id: 'a', name: 'web', account: 'root' }])
  const dialog = review(vm.additions)
  dialog.unavailable.add('a')
  assert.equal(dialog.missing, 1)
  assert.equal(dialog.canConfirm, false)
  dialog.unavailable.clear()
  assert.equal(dialog.canConfirm, true)
  vm.additions[0].account = ' ops '
  const post = vm.$axios.post
  vm.$axios.post = async () => { throw new Error('failed') }
  await assert.rejects(vm.save(), /failed/)
  assert.equal(vm.saving, false)
  assert.equal(vm.additions[0].account, ' ops ')
  vm.$axios.post = post
  await vm.save()
  assert.equal(vm.additions, null)
  await vm.remove({ ids: ['b'] })
  assert.deepEqual(calls, [
    ['/inv/targets/', { add: [{ id: 'a', account: 'ops' }] }],
    'reload',
    ['/inv/targets/', { remove: ['b'] }],
    'reload'
  ])
})

test('run options keep scope visible and expose preconfigured advanced settings', async () => {
  const dialog = await component('Job/JobRunOptionsForm', {
    AutoDataForm: {},
    ...runOptions,
    RUN_OPTION_FIELD_NAMES: Object.keys(runOptions.RUN_OPTION_FIELDS),
    runOptionFieldsMeta: () => ({})
  })
  const settings = (run_options) =>
    dialog.data.call({ preview: { job_type: 'playbook', run_options }, $t: (key) => key })
  const defaults = settings({})
  assert.deepEqual(defaults.fields[0][1], ['run_check', 'run_diff', 'run_limit'])
  assert.equal(defaults.fields[1][2].collapsed, true)
  for (const options of [
    { forks: 4 },
    { tags: ['setup'] },
    { skip_tags: ['db'] },
    { verbosity: 1 }
  ]) {
    assert.equal(settings(options).fields[1][2].collapsed, false)
  }
})

test('validation expands the group and section containing an invalid field', async () => {
  const form = await component('../../components/Form/AutoDataForm/index', {
    DataForm: {},
    FormGroupHeader: {}
  })
  const emitted = []
  const vm = {
    ...form.methods,
    $emit: (...args) => emitted.push(args),
    groups: [
      { name: 'advanced', fields: [{ id: 'run_tags' }] },
      { name: 'bindings', fields: [{ id: 'variable' }] }
    ],
    collapsedGroups: { advanced: true, bindings: true },
    groupSections: { advanced: 'run' },
    collapsedSections: { run: true }
  }
  vm.handleInvalid(false, ['run_tags'])
  assert.deepEqual(vm.collapsedGroups, { advanced: false, bindings: true })
  assert.equal(vm.collapsedSections.run, false)
  assert.deepEqual(emitted, [['invalid', false]])
})

test('inline content forwards edits and script selections and disables both together', async () => {
  const { compile, createSSRApp, h } = await import('vue')
  const { renderToString } = await import('vue/server-renderer')
  const path = 'Job/components/InlineScriptEditor'
  const file = new URL('../src/views/ops/' + path + '.vue', import.meta.url)
  let code, copy, selected, edited
  const field = await component(path, {
    ...asyncComponents,
    CodeEditor: (props) => {
      code = props
      return h('pre', props.modelValue)
    },
    LoadTemplateLink: (props) => {
      copy = props
      return h('button', 'LoadTemplate')
    }
  })
  field.render = compile(parse(await readFile(file, 'utf8')).descriptor.template.content)
  for (const disabled of [false, true]) {
    const app = createSSRApp(field, {
      modelValue: 'pwd',
      disabled,
      'onUpdate:modelValue': (value) => { edited = value },
      onSelect: (script) => { selected = script }
    })
    app.config.globalProperties.$t = (key) => key
    app.component('QuestionFilled', () => null)
    app.component('ElButton', (_, { slots }) => h('button', slots.default()))
    const html = await renderToString(app)
    assert.match(html, /pwd.*BuiltinVariable.*LoadTemplate/)
    assert.equal(!!code.options.readOnly, disabled)
    assert.equal(!!copy.disabled, disabled)
    if (!disabled) {
      code['onUpdate:modelValue']('uptime')
      assert.equal(edited, 'uptime')
      const script = { args: 'whoami' }
      copy.onSelect(script)
      assert.equal(selected, script)
    }
  }
})

test('copying a script fills the editor and reveals copied parameters without mutating the script', async () => {
  const link = await component('Job/components/LoadTemplateLink', { AdhocOpenDialog: {} })
  const vm = editor()
  const form = vm.afterGetFormValue(vm.initial)
  const expanded = []
  const context = {
    $emit(event, script) {
      vm.fieldsMeta.args.on[event]([script], (patch) => Object.assign(form, patch))
    },
    expandFormFields: (fields) => expanded.push(...fields)
  }
  const source = {
    args: 'print(1)',
    module: { value: 'python' },
    variable: [{ id: 'original', var_name: 'region', type: 'text' }]
  }
  link.methods.onSelectAdhoc.call(context, source)
  assert.deepEqual(expanded, ['variable'])
  assert.equal(form.args, 'print(1)')
  assert.equal(form.module, 'python')
  assert.equal(vm.fieldsMeta.args.el.options.mode, 'python')
  assert.deepEqual(form.variable, [{ var_name: 'region', type: 'text' }])
  assert.equal(source.variable[0].id, 'original')
  assert.deepEqual(vm.fieldsMeta.input_bindings.el.overrides, form.variable)
  link.methods.onSelectAdhoc.call(context, { args: 'pwd', module: 'shell' })
  assert.deepEqual(expanded, ['variable'])
  assert.deepEqual(form.variable, [])
  assert.equal(form.module, 'shell')
})

test('job type separates resource references from command execution methods', () => {
  const vm = editor()
  const { execution_source: source, module: method } = vm.fieldsMeta
  assert.equal(source.type, 'radio-group')
  assert.deepEqual(source.options.map((item) => item.value), ['inline', 'project'])
  assert.equal(method.type, 'select')
  const form = vm.afterGetFormValue({ ...vm.initial, args: 'uptime' })
  const content = vm.fields.find(([title]) => title === 'OpsInventory.ExecutionContent')[1]
  const visible = () => content.filter((key) => !vm.fieldsMeta[key].hidden(form))
  assert.deepEqual(visible(), ['execution_source', 'module', 'args'])
  assert.equal(form.module, 'shell')
  form.module = 'python'
  method.on.change([form.module])
  assert.equal(vm.fieldsMeta.args.el.options.mode, 'python')
  const choose = (value) => {
    form.execution_source = value
    source.on.change([value], (patch) => Object.assign(form, patch))
    return vm.cleanFormValue(form)
  }
  const select = (value) => {
    form.resource = value
    vm.fieldsMeta.resource.on.change([value], patch => Object.assign(form, patch))
    return vm.cleanFormValue(form)
  }
  choose('project')
  const playbook = select('deploy')
  assert.deepEqual(visible(), ['execution_source', 'resource', 'project_revision', 'playbook_entry'])
  assert.equal(playbook.type, 'playbook')
  assert.equal(playbook.project, 'deploy')
  assert.equal(playbook.args, '')
  assert.equal(playbook.script, null)
  form.project_revision = 3
  const script = select('script:health')
  assert.equal(script.project_revision, null)
  assert.equal('resource' in script, false)
  assert.deepEqual(visible(), ['execution_source', 'resource', 'script_revision'])
  assert.equal(script.script, 'health')
  assert.equal(script.project, null)
  assert.equal(script.args, '')
  const command = choose('inline')
  assert.deepEqual(visible(), ['execution_source', 'module', 'args'])
  assert.equal(command.type, 'adhoc')
  assert.equal(command.module, 'python')
  assert.equal(command.args, 'uptime')
  assert.equal(command.script, null)
  assert.equal(command.project, null)
  assert.equal('execution_source' in command, false)
  assert.equal(vm.fieldsMeta.args.el.options.mode, 'python')
})

test('editing restores job type and module, and quick commands hide the type selector', () => {
  const vm = editor((perm) => perm === 'ops.view_script')
  const edit = (job) => vm.afterGetFormValue({ id: 'j1', type: 'adhoc', ...job })
  const command = edit({ module: { value: 'win_shell' } })
  assert.equal(command.module, 'win_shell')
  assert.equal(command.execution_source, 'inline')
  assert.equal(vm.fieldsMeta.args.el.options.mode, 'win_shell')
  const script = edit({ script: 's1' })
  assert.equal(script.execution_source, 'project')
  assert.equal(vm.fieldsMeta.resource.hidden(script), false)
  const playbook = edit({ type: { value: 'playbook' }, project: 'p1' })
  assert.equal(playbook.execution_source, 'project')
  assert.equal(vm.fieldsMeta.resource.hidden(playbook), false)
  const source = vm.fieldsMeta.execution_source
  assert.deepEqual(source.options.map((o) => o.disabled), [false, false])
  vm.instantTask = true
  assert.equal(source.hidden(command), true)
  assert.equal(vm.fieldsMeta.module.hidden(command), false)
})

test('a script project uses the selected entry for execution, preview and module overrides', () => {
  const vm = editor()
  vm.afterGetRemoteMeta({ module: { choices: [
    { value: 'python', label: 'Python' }, { value: 'shell', label: 'Shell' },
    { value: 'mysql', label: 'MySQL' }
  ] } })
  const form = vm.afterGetFormValue({ ...vm.initial, id: 'job', project: 'tools', module: null,
    playbook_entry: 'scripts/health.py', inventory: 'prod', project_revision: 2 })
  assert.equal(form.execution_source, 'project')
  const fields = vm.fieldsMeta
  fields.playbook_entry.on.resolved([{ kind: 'script', module: 'python' }], patch => Object.assign(form, patch))
  assert.equal(form.type, 'adhoc')
  assert.equal(fields.project_module.hidden(form), false)
  assert.equal(fields.module.hidden(form), true)
  assert.equal(fields.args.hidden(form), true)
  assert.equal(fields.project_revision.hidden(form), false)
  assert.deepEqual(fields.project_module.options.map(o => o.value), ['auto', 'python', 'shell'])
  assert.equal(fields.project_module.options[0].label, 'AutoDetect (Python)')
  const saved = vm.cleanFormValue(form)
  assert.equal(saved.module, null)
  assert.equal(saved.project, 'tools')
  assert.equal(saved.project_revision, 2)
  assert.equal(saved.playbook_entry, 'scripts/health.py')
  assert.equal(saved.args, '')
  assert.equal(preview.methods.body(form).module, 'python')
  form.project_module = 'shell'
  assert.equal(vm.cleanFormValue(form).module, 'shell')
  assert.equal(preview.methods.body(form).module, 'shell')
})

test('job reference selectors use workspace-scoped ID filters for single selections', () => {
  const vm = editor()
  assert.equal(vm.fieldsMeta.resource.el.ajax.url, '/api/v1/ops/projects/catalog/')
  assert.equal(vm.fieldsMeta.resource.el.ajax.useIdFilter, true)
  assert.equal(picker.data().ajax.useIdFilter, true)
})

test('renaming, merging and splitting groups preserves variables and reports collisions', () => {
  const state = rows.targetState(
    {
      groups: [
        { name: 'db', assets: ['a'], vars: { port: 80 } },
        { name: 'web', nodes: ['n'], vars: { port: 81 } }
      ]
    },
    true
  )
  const rename = (group) =>
    rows.updateTargetRows(state, [{ ...state.rows[0], group }, state.rows[1]])
  rename('web')
  let result = rows.targetDefinition(state)
  assert.equal(result.value.groups.length, 1)
  assert.deepEqual(Targets.definitionErrors(result.value)['groups.0.vars'], { 1: 'duplicate' })
  rename('database')
  assert.deepEqual(
    rows.targetDefinition(state).value.groups.map((g) => g.vars.port),
    [80, 81]
  )
  rename('web')
  rows.setGroupVariables(state.rows, 'web', [{ name: 'port', value: 90 }])
  rename('other')
  result = rows.targetDefinition(state)
  assert.deepEqual(
    result.value.groups.map((g) => g.vars),
    [{}, { port: 90 }]
  )
  rename('web')
  rows.updateTargetRows(state, [state.rows[0]])
  assert.deepEqual(rows.targetDefinition(state).value.groups[0].vars, { port: 90 })
})

const inventoryEditor = await component('Inventory/components/TargetsEditor', {
  ...rows, ...Targets, TargetRanges: rangeEditor, TargetVariableSection: {},
  InventoryTargetDialog: accountDialog, TargetSummary: {}, ExecutionTargetPicker: selection,
  VariablesEditor: {}, toRaw: (v) => v, cloneDeep: structuredClone
})

test('inventory creation previews pending accounts and only confirms targets into the form', () => {
  const changes = []
  const vm = {
    ...inventoryEditor.methods,
    state: rows.targetState({ vars: { env: 'prod' }, groups: [{ name: 'db', vars: { port: 80 } }] }, true),
    refs: {},
    $emit: (event, value) => changes.push([event, value])
  }
  for (const key of ['result', 'assetRows', 'assetNames']) {
    Object.defineProperty(vm, key, { get: inventoryEditor.computed[key].bind(vm) })
  }
  const assets = ['a', 'b', 'c', 'd'].map(id => ({ id, name: 'web-' + id, account: 'ops' }))
  vm.openTargets(assets)
  const dialog = review(vm.draftRows, vm.state)
  assert.equal(dialog.assets.length, 4)
  dialog.assets[0].account = ''
  assert.equal(dialog.canConfirm, false)
  dialog.assets[0].account = 'deploy'
  assert.equal(dialog.canConfirm, true)
  assert.equal(dialog.result.value.ranges[0].account, 'deploy')
  assert.equal(vm.result.value.ranges, undefined)
  assert.deepEqual(changes, [])
  vm.confirmTargets()
  assert.equal(vm.draftRows, null)
  assert.deepEqual(changes.map(([event]) => event), ['update:modelValue', 'change'])
  assert.deepEqual(vm.result.value.vars, { env: 'prod' })
  assert.deepEqual(vm.result.value.groups[0].vars, { port: 80 })
  assert.equal(vm.assetNames, 'web-a · web-b · web-c')
  vm.openTargets()
  vm.draftRows.at(-1).account = 'root'
  vm.draftRows.splice(1, 1)
  vm.draftRows = null
  vm.openTargets()
  assert.deepEqual(review(vm.draftRows, vm.state).assets.map(row => row.account), ['deploy', 'ops', 'ops', 'ops'])
  assert.equal(changes.length, 2)
  assert.equal(review([], vm.state).canConfirm, false)
})

test('grouping switches keep targets and account order and require confirmation to remove groups', async () => {
  const model = Targets.normalizeDefinition({
    ranges: [
      { kind: 'labels', ids: ['x'], account: 'ops', group: 'web' },
      { kind: 'assets', ids: ['y'], account: 'user' }
    ],
    groups: [{ name: 'web', vars: { port: 80 } }]
  })
  const vm = {
    ...inventoryEditor.methods,
    state: rows.targetState(model, true),
    $emit() {},
    $t: (k) => k,
    $confirm: async () => {
      throw new Error('cancel')
    },
    get result() {
      return inventoryEditor.computed.result.call(this)
    },
    get groups() {
      return inventoryEditor.computed.groups.call(this)
    }
  }
  await vm.toggleGroups(false)
  assert.equal(vm.state.grouped, true)
  vm.$confirm = async () => true
  await vm.toggleGroups(false)
  assert.deepEqual(vm.emitted.groups, [])
  assert.deepEqual(vm.emitted.ranges, [
    { kind: 'labels', ids: ['x'], account: 'ops' },
    model.ranges[1]
  ])
  await vm.toggleGroups(true)
  assert.deepEqual(vm.emitted, model)
})

test('the group picker suggests unique names and lets the user reuse an existing group', async () => {
  const ranges = rangeEditor
  const vm = {
    ...ranges.methods,
    refs: { nodes: { n: { name: '/生产/Web' } } },
    names: new Map(),
    groups: ['Web']
  }
  vm.remember('labels', [{ label: 'role:db', value: 'x' }])
  vm.suggest({ kind: 'selector', selector: { nodes: ['n'], labels: ['x'] } }, '', (items) => {
    assert.deepEqual(
      items.map((item) => item.value),
      ['Web_2', 'db', 'Web']
    )
  })
})

test('the inventory preview keeps counts visible and long host lists closed until expanded', async () => {
  const { compile, createSSRApp, h } = await import('vue')
  const { renderToString } = await import('vue/server-renderer')
  const path = 'Inventory/components/TargetsPreview'
  const panel = await component(path, {
    ...Targets,
    SettingsExpandIcon: (props) => h('i', { 'data-expanded': String(props.expanded) })
  })
  const file = new URL('../src/views/ops/' + path + '.vue', import.meta.url)
  panel.render = compile(parse(await readFile(file, 'utf8')).descriptor.template.content)
  const preview = {
    total: 10,
    runnable: 0,
    excluded_count: 10,
    excluded: Array.from({ length: 10 }, (_, id) => ({
      asset_id: id,
      name: 'host-' + id,
      error: 'excluded'
    })),
    conflicts: [{ var: 'port', groups: ['a', 'b'], winner: 'b', hosts: 1 }]
  }
  async function render(compact, expanded = false, hostTab = '') {
    const view = {
      ...panel,
      created() {
        this.expanded = expanded
      }
    }
    const host = ({ host, excluded }) => (excluded ? host.name + ' ' + host.error : host.name)
    const app = createSSRApp(() => h(view, { preview, compact, hostTab }, hostTab ? { host } : {}))
    app.config.globalProperties.$t = (key) => key
    app.directive('loading', {})
    app.component('ElAlert', (props) => h('aside', props.title))
    app.component('ElButton', () => null)
    return renderToString(app)
  }
  const closed = await render(true)
  assert.match(closed, /aria-expanded="false"/)
  assert.match(closed, /OpsInventory.Excluded\s*<strong>10/)
  assert.match(closed, /OpsInventory.VarConflicts/)
  assert.doesNotMatch(closed, /host-9/)
  assert.match(await render(true, true), /host-9/)
  assert.match(await render(false), /host-9/)
  preview.required_error = 'blocked on host-0'
  Object.assign(preview.excluded[0], { required: true, sources: ['assets', 'nodes', 'labels'] })
  assert.match(await render(true), /blocked on host-0/)
  const details = await render(true, true)
  assert.match(details, /OpsInventory.FixedAsset \/ Nodes \/ Tags/)
  assert.match(details, /OpsInventory.RequiredAsset/)
  preview.groups = [{ name: 'web', hosts: 1 }]
  preview.hosts = [{ name: 'web-server', groups: ['web'] }]
  const grouped = await render(true, true)
  assert.match(
    grouped,
    /<button type="button" class="targets-preview__group-head" aria-expanded="false">/
  )
  assert.match(grouped, /data-expanded="true"/)
  assert.match(grouped, /data-expanded="false"/)
  assert.doesNotMatch(grouped, /fa-caret|web-server/)
  const vm = { ...panel.data(), ...panel.methods, preview }
  vm.toggle('web')
  assert.equal(vm.isOpen('web'), true)
  assert.equal(panel.computed.groupRows.call(vm)[0].members.hosts[0].name, 'web-server')
  assert.equal(preview.target_group, undefined)
  preview.target_group = 'web'
  preview.groups[0].excluded = 1
  preview.excluded[0].groups = ['web']
  const selected = await render(false)
  const members = selected.match(/<ul class="targets-preview__hosts">([\s\S]*?)<\/ul>/)[1]
  assert.match(members, /web-server/)
  assert.match(members, /host-0/)
  assert.doesNotMatch(members, /host-1/)
  assert.equal(vm.isOpen('constructor'), false)

  delete preview.target_group

  Object.assign(preview, {
    groups: [],
    total: 31,
    runnable: 21,
    ungrouped: 21,
    hosts: Array.from({ length: 21 }, (_, id) => ({ asset_id: id + 10, name: 'web-' + id }))
  })
  preview.excluded[9].error = 'account unavailable'
  const hosts = await render(false, false, 'hosts')
  assert.match(hosts, /web-20/)
  assert.match(hosts, /blocked on host-0/)
  assert.doesNotMatch(hosts, /host-9|targets-preview__group-head/)
  const excluded = await render(false, false, 'excluded')
  assert.match(excluded, /host-9 account unavailable/)
  assert.match(excluded, /blocked on host-0/)
  assert.doesNotMatch(excluded, /web-20/)
})

test('batch additions create one editable row per asset and ignore duplicates across pages', () => {
  const state = rows.targetState({}, true)
  const ids = Array.from({ length: 65 }, (_, i) => 'host-' + i)
  const vm = {
    ...rangeEditor.methods,
    inventory: true,
    pageSize: 10,
    keys: [],
    refs: {},
    unavailable: new Set(),
    errors: {},
    get pendingRows() {
      return rangeEditor.computed.pendingRows.call(this)
    },
    get modelValue() {
      return state.rows
    },
    get selectedAssets() {
      return rangeEditor.computed.selectedAssets.call(this)
    },
    get filteredRows() {
      return rangeEditor.computed.filteredRows.call(this)
    },
    get visibleRows() {
      return rangeEditor.computed.visibleRows.call(this)
    },
    emitRows(list) {
      rows.updateTargetRows(state, list)
    }
  }
  vm.addTargets(
    [...ids.slice(0, 10), ids[0]].map((id) => ({ id, name: 'web', address: '10.0.0.1' }))
  )
  assert.equal(vm.assetLabel(state.rows[0]), 'web (10.0.0.1)')
  assert.equal(vm.onlyPending, true)
  vm.update(0, { group: 'web', account: 'deploy' })
  state.grouped = true
  vm.onlyPending = false
  vm.addTargets(ids.map((id) => ({ id, name: 'team-host' })))
  assert.equal(vm.onlyPending, true)
  assert.equal(vm.page, 1)
  assert.equal(vm.visibleRows[0].index, 1)
  assert.equal(vm.assetLabel(vm.visibleRows[9].row), 'team-host')
  assert.equal(state.rows.length, 65)
  assert.equal(vm.selectedAssets.includes(ids[0]), true)
  assert.equal(vm.selectedAssets.includes('different'), false)
  assert.equal(state.rows[0].account, 'deploy')
  assert.equal(state.rows[0].group, 'web')
  assert.deepEqual(
    state.rows.map((r) => r.ids),
    ids.map((id) => [id])
  )
  assert.equal(rows.appendAssets(state.rows, ids), state.rows)
  for (const [i, row] of state.rows.entries()) if (i) row.account = 'user_' + i
  const { value } = rows.targetDefinition(state)
  assert.deepEqual(Targets.definitionErrors(value), {})
  assert.equal(Targets.invalidRanges(value.ranges, true), true)
  assert.deepEqual(rows.targetDefinition(rows.targetState(value, true)).value, value)
  rangeEditor.watch['pendingRows.size'].handler.call(vm, vm.pendingRows.size, 64)
  assert.equal(vm.onlyPending, false)
  vm.page = 2
  vm.remove(10)
  assert.equal(vm.selectedAssets.includes(ids[10]), false)
  assert.equal(vm.visibleRows[0].row.ids[0], ids[11])
})

test('legacy batches split only for inventories and preserve group variables and the first explicit account', () => {
  const model = Targets.normalizeDefinition({
    ranges: [
      { kind: 'assets', ids: ['a', 'b'], account: 'deploy', group: 'web' },
      { kind: 'assets', ids: ['a', 'c'], account: 'db', group: 'db' },
      { kind: 'nodes', ids: ['n', 'm'], account: 'ops' }
    ],
    groups: [
      { name: 'web', vars: { a: 1 } },
      { name: 'db', vars: { b: 2 } }
    ]
  })
  assert.deepEqual(rows.targetDefinition(rows.targetState(model, false)).value, model)
  const state = rows.targetState(model, true)
  assert.deepEqual(
    state.rows.map((r) => r.ids),
    [['a'], ['b'], ['c'], ['n', 'm']]
  )
  assert.deepEqual(
    state.rows.map((r) => r.account),
    ['deploy', 'deploy', 'db', 'ops']
  )
  assert.deepEqual(
    state.rows[0].extraGroups.map((g) => g.group),
    ['db']
  )
  const saved = rows.targetDefinition(state).value
  assert.deepEqual(saved.groups.find((g) => g.name === 'db').assets, ['a'])
  assert.deepEqual(
    saved.groups.map((g) => g.vars),
    [{ a: 1 }, { b: 2 }]
  )
  state.rows[1].account = 'admin'
  const updated = rows.targetDefinition(state).value
  assert.deepEqual(
    updated.ranges.map((r) => r.account),
    ['deploy', 'admin', 'db', 'ops']
  )
  assert.deepEqual(
    rows.targetState(updated, true).rows[0].extraGroups.map((g) => g.group),
    ['db']
  )
})

test('target selection opens the shared asset dialog directly with its standard tree and label search', async () => {
  const { compile, createSSRApp, h } = await import('vue')
  const { renderToString } = await import('vue/server-renderer')
  async function renderOf(path) {
    const file = new URL('../src/' + path + '.vue', import.meta.url)
    return compile(parse(await readFile(file, 'utf8')).descriptor.template.content)
  }
  const dialog = (props, { slots }) => h('dialog', { 'data-title': props['confirm-title'] }, slots.default())
  const tree = (props) =>
    h('div', {
      class: 'tree',
      'data-nodes': !!props['tree-setting'].nodeCheckbox,
      'data-label-search': props['header-actions'].hasLabelSearch
    })
  const assetPicker = {
    ...(await component('../../components/Apps/AssetSelect/dialog', {
      Dialog: dialog,
      AssetTreeTable: tree,
      location: { origin: 'http://localhost' },
      _: { cloneDeep: (v) => [...v] }
    })),
    render: await renderOf('components/Apps/AssetSelect/dialog')
  }
  const targetPicker = {
    ...selection,
    components: {
      ...selection.components,
      AccountMatchOrder: {
        props: ['order', 'disabled', 'labelled', 'invalidOrder', 'fallback'],
        render: await renderOf('views/ops/ExecutionTargets/AccountMatchOrder')
      },
      AssetSelectDialog: assetPicker
    },
    render: await renderOf('views/ops/ExecutionTargets/index')
  }
  const render = async (component, props = {}) => {
    const app = createSSRApp(component, { title: 'Assets', visible: true, ...props })
    app.config.globalProperties.$t = (key) => key
    app.config.globalProperties.$hideButtonTooltips = true
    app.config.globalProperties.$store = { getters: { 'opsWorkspace/perms': { isTeam: true } } }
    app.directive('loading', {})
    for (const name of [
      'ElTag',
      'ElInput',
      'ElCheckbox',
      'ElPagination',
      'ElPopover',
      'Plus',
      'Monitor',
      'Warning',
      'Search',
      'Switch',
      'Close',
      'Check',
      'ElIcon',
      'ElScrollbar',
      'ElEmpty',
      'Folder',
      'ArrowDown'
    ])
      app.component(name, () => null)
    app.component('ElTooltip', (_, { slots }) => slots.default())
    app.component('ElButton', (_, { slots }) => h('button', slots.default?.()))
    app.component('ElInputTag', (_, { slots }) =>
      h('div', { class: 'priority' }, [h('input'), h('div', { class: 'suffix' }, slots.suffix?.())])
    )
    app.component('ElSelect', (_, { slots }) => h('select', [slots.prefix?.(), slots.default()]))
    app.component('ElOption', props => h('option', props.label))
    return renderToString(app)
  }
  const standalone = await render(assetPicker)
  assert.equal(standalone.match(/<dialog/g).length, 1)
  assert.doesNotMatch(standalone, /asset-dialog--embedded/)
  const initial = await render(targetPicker)
  assert.doesNotMatch(initial, /<dialog|NextStep|Previous/)
  assert.match(initial, /OpsInventory.AccountMatchOrder.*priority.*ResourceSelectDialogTitle/)
  const compact = await render(targetPicker, { compact: true })
  assert.match(compact, /ResourceSelectDialogTitle/)
  assert.doesNotMatch(compact, /target-picker__controls|priority|AccountMatchOrder|<dialog/)
  const sidebar = {
    ...quickList,
    components: {
      ...quickList.components, ExecutionTargetPicker: targetPicker,
      QuickTargetPanel: { ...quickPanel, render: await renderOf('views/ops/QuickRun/QuickTargetPanel') }
    },
    render: await renderOf('views/ops/QuickRun/QuickAssetList')
  }
  const empty = await render(sidebar, { modelValue: [], action: 'execute' })
  assert.match(empty, /selectedAssets.*class="count">0<.*empty-device.*AddAsset/)
  assert.doesNotMatch(empty, /selection-bar|pending-actions/)
  const populated = await render(sidebar, {
    modelValue: [{ id: 'db', name: 'Database', checked: true, account: '' }], action: 'upload'
  })
  assert.match(populated, /selectedAssets.*class="count">1<.*AddAsset.*pending-actions.*clear-pending/)
  assert.match(populated, /selection-bar.*RemoveSelected.*pending-actions/)
  assert.match(populated, /<button[^>]*class="switch-account"[^>]*>.*class="account">SelectAccount.*<[/]button>/)
  assert.doesNotMatch(populated, /empty-device|remove-asset/)
  const inDialog = await render({
    ...targetPicker,
    data: () => ({ ...selection.data(), selecting: true })
  }, { compact: true })
  assert.match(inDialog, /<dialog.*AccountMatchOrder.*priority.*class="tree tree-table"/)
  assert.match(inDialog, /class="suffix".*WhenUnmatched.*ChooseManually.*FirstPrivileged.*FirstAvailable/)
  assert.match(inDialog, /data-title="Confirm"/)
  const jobDialog = await render({
    ...targetPicker,
    data: () => ({ ...selection.data(), selecting: true })
  }, { compact: true, nextStep: true })
  assert.match(jobDialog, /data-title="NextStep"/)
  const labelled = await render(targetPicker, { labelled: true })
  assert.doesNotMatch(labelled, /<span>OpsInventory.AccountMatchOrder/)
  assert.match(
    labelled,
    /target-picker__controls.*priority.*<\/div>.*target-picker__help.*<\/div>.*target-picker__assets.*ResourceSelectDialogTitle/
  )
  const opened = await render({
    ...targetPicker,
    data: () => ({ ...selection.data(), selecting: true })
  })
  assert.equal(opened.match(/<dialog/g).length, 1)
  assert.match(opened, /data-nodes="false"/)
  assert.match(opened, /data-label-search="true"/)
  assert.doesNotMatch(opened, /asset-dialog--embedded|target-sources|NextStep|Previous/)
})

test('the standard asset picker uses the active personal assets or team execution pool', () => {
  const url = selection.computed.assetUrl
  assert.match(url.call({ isTeam: false }), /is_active=true/)
  assert.equal(url.call({ isTeam: true }), '/api/v1/workspaces/pool-assets/?action=execute')
  const inactive = { id: 'asset', is_active: false }
  assert.equal(targetSelection().canSelect(inactive), false)
})

test('only explicitly confirmed assets are added, with their names and addresses', async () => {
  const vm = targetSelection(['old'])
  const state = rows.targetState({ ranges: [{ kind: 'assets', ids: ['old'], account: 'ops' }] }, true)
  vm.$emit = (event, targets) => {
    assert.equal(event, 'confirm')
    rangeEditor.methods.addTargets.call(
      {
        modelValue: state.rows,
        pendingRows: new Set(),
        pageSize: 10,
        emitRows: (list) => rows.updateTargetRows(state, list)
      },
      targets
    )
  }
  await vm.confirm(['old', 'web'], [
    { id: 'db', name: 'DB' },
    { id: 'web', name: 'Web', address: '10.0.0.1' }
  ])
  assert.equal(state.rows.length, 2)
  assert.equal(state.rows[0].account, 'ops')
  assert.equal(state.rows[1].assetName, 'Web')
  assert.equal(state.rows[1].address, '10.0.0.1')
})

test('empty selections and already added assets skip account matching', async () => {
  const vm = targetSelection(['existing'])
  vm.setOrder(['ops'])
  await vm.confirm([], [])
  await vm.confirm(['existing'], [{ id: 'existing' }])
  assert.equal(vm.resolving, false)
})

test('a saved asset batch leaves room for all dynamic rules after an edit', () => {
  const batch = { kind: 'assets', ids: ['a', 'b', 'c'], account: 'deploy' }
  const state = rows.targetState({ ranges: [batch] }, true)
  assert.deepEqual(rows.targetDefinition(state).value.ranges, [batch])
  for (let i = 0; i < Targets.MAX_GROUPS; i++)
    state.rows.push(rows.newTarget({ kind: 'nodes', ids: ['n' + i] }))
  const { value, paths } = rows.targetDefinition(state)
  assert.deepEqual(
    value.ranges.slice(0, 3).map((row) => row.ids),
    [['a'], ['b'], ['c']]
  )
  assert.equal(paths.at(-1), 'ranges.' + (value.ranges.length - 1))
  assert.equal(Targets.invalidRanges(value.ranges), false)
  state.rows.push(rows.newTarget({ kind: 'labels', ids: ['prod'] }))
  assert.equal(Targets.invalidRanges(rows.targetDefinition(state).value.ranges), true)
})

test('the inventory renders individual assets and a single reusable target action', async () => {
  const { compile, createSSRApp, h } = await import('vue')
  const { renderToString } = await import('vue/server-renderer')
  const file = new URL('../src/views/ops/Inventory/components/TargetRanges.vue', import.meta.url)
  const render = compile(parse(await readFile(file, 'utf8')).descriptor.template.content)
  const ids = Array.from({ length: 11 }, (_, i) => 'asset-' + i)
  const modelValue = rows.appendAssets(
    [],
    ids,
    ids.map((id) => ({ id, name: 'web-' + id }))
  )
  modelValue[0].account = 'ops'
  modelValue[0].group = 'saved'
  const app = createSSRApp({
    ...rangeEditor, render,
    components: {
      ...rangeEditor.components,
      ExecutionTargetPicker: () => h('div', 'ExecutionTargetPicker'),
      ExecutionAccountSelect: (props) => h('select', { 'data-asset': props['asset-id'] }),
      TargetStatusTabs: (props) =>
        h('div', (props.modelValue ? 'Pending ' : 'All ') + props.pending + '/' + props.total)
    }
  }, { inventory: true, grouped: true, modelValue })
  app.config.globalProperties.$t = (key, params) => params?.account || key
  app.component('ElButton', (_, { slots }) => h('button', slots.default?.()))
  app.component('ElInput', (props) => h('input', { placeholder: props.placeholder }))
  app.component('ElSwitch', () => h('button', 'EnableGroups'))
  for (const name of ['ElOption', 'ElSelect', 'ElAutocomplete', 'ElTag']) {
    app.component(name, () => null)
  }
  app.component('ElCheckbox', () => h('input', { type: 'checkbox' }))
  app.component('ElPagination', () => h('nav'))
  const html = await renderToString(app)
  assert.doesNotMatch(html, /type="checkbox"|OpsInventory.RequiredAsset/)
  assert.doesNotMatch(html, /EnableGroups|has-groups|target-range__groups|OpsInventory.GroupHint/)
  assert.match(html, /web-asset-10/)
  assert.doesNotMatch(html, /web-asset-0/)
  assert.equal(modelValue[0].group, 'saved')
  assert.equal(html.match(/<select data-asset=/g).length, 10)
  assert.match(html, /Pending 10\/11/)
  assert.match(html, /ExecutionTargetPicker/)
  assert.doesNotMatch(html, /AddAsset|AddNode/)
  assert.doesNotMatch(html, /OpsInventory.AddTags|OpsInventory.AdvancedFilter/)
  assert.doesNotMatch(html, /<nav/)
})

test('required assets survive legacy storage, batch splitting and duplicates without marking their neighbours', () => {
  const state = rows.targetState(
    { assets: ['a'], ranges: [{ kind: 'assets', ids: ['b', 'c'], account: 'ops' }] },
    true
  )
  state.rows[0].required = true
  state.rows[1].required = true
  const saved = rows.targetDefinition(state).value
  assert.deepEqual(saved.assets, [])
  assert.deepEqual(
    saved.ranges.map((row) => [row.ids, row.required]),
    [
      [['a'], true],
      [['b'], true],
      [['c'], undefined]
    ]
  )
  assert.deepEqual(rows.targetDefinition(rows.targetState(saved, true)).value, saved)
  const duplicate = rows.targetState({ ...saved, assets: ['a'] }, true)
  assert.equal(duplicate.rows.length, 3)
  assert.equal(duplicate.rows[0].required, true)
  duplicate.rows[0].required = false
  assert.deepEqual(rows.targetDefinition(duplicate).value.assets, ['a'])
  assert.match(Targets.definitionLines(saved, {}, { required: 'mandatory' }).join(' '), /mandatory/)
})

test('the confirmation dialog keeps required assets selected and never opts in a newly added asset', async () => {
  const dialog = await component('Adhoc/components/ConfirmRunAssetsDialog', { Dialog: {} })
  const assets = { runnable: [{ id: 'db', required: true }, { id: 'web' }] }
  const vm = {
    assets,
    selected: new Set(['db', 'web']),
    $t: (k) => k,
    $message: { error: () => {} },
    $emit: () => assert.fail('must not submit')
  }
  dialog.methods.selectAll.call(vm, false)
  assert.deepEqual([...vm.selected], ['db'])
  vm.initialSelection = ['web']
  dialog.watch.activeAssets.handler.call(vm, assets)
  assert.deepEqual([...vm.selected], ['web'])
  dialog.methods.onConfirm.call(vm)
})

test('inventory variable sections use the form toggle and reopen for saved values and validation errors', async () => {
  const { compile, createSSRApp, h } = await import('vue')
  const { renderToString } = await import('vue/server-renderer')
  const headerPath = '../../components/Form/FormGroupHeader/index'
  const sectionPath = 'Inventory/components/TargetVariableSection'
  const header = await component(headerPath)
  const section = await component(sectionPath, { FormGroupHeader: header })
  for (const [path, target] of [
    [headerPath, header],
    [sectionPath, section]
  ]) {
    const file = new URL('../src/views/ops/' + path + '.vue', import.meta.url)
    target.render = compile(parse(await readFile(file, 'utf8')).descriptor.template.content)
  }
  async function render(props) {
    const app = createSSRApp(section, { title: '@web', ...props })
    app.component('ElIcon', (_, { slots }) => h('i', slots.default()))
    app.component('ArrowRight', () => h('span', 'right'))
    app.component('ArrowDown', () => h('span', 'down'))
    return renderToString(app)
  }
  const context = {}
  const advanced = createSSRApp({
    render: () => h(section, { title: 'Advanced', target: '#vars' }, () => h('input'))
  })
  assert.doesNotMatch(await renderToString(advanced, context), /aria-expanded|<input/)
  assert.match(context.teleports['#vars'], /<input/)
  const closed = await render({})
  assert.match(closed, /aria-expanded="false"/)
  assert.match(closed, />right</)
  assert.match(await render({ defaultExpanded: true }), /aria-expanded="true"/)
  assert.match(await render({ hasValues: true }), />down</)
  assert.match(await render({ invalid: true }), /aria-expanded="true"/)
  const vm = { expanded: false }
  section.watch.invalid.call(vm, true)
  assert.equal(vm.expanded, true)
  section.watch.invalid.call(vm, false)
  assert.equal(vm.expanded, true)
})

test('a script job groups parameter sources and the execution environment together', () => {
  const vm = editor()
  const input_bindings = { region: { source: 'variable', name: 'zone' } }
  const form = vm.afterGetFormValue({
    ...vm.initial,
    script: 's',
    execution_source: 'script',
    inventory: 'i',
    input_bindings
  })
  const group = (name) => vm.fields.find(([, fields]) => fields.includes(name))
  assert.equal(group('input_bindings')[2].collapsed, false)
  assert.equal(group('input_bindings')[0], 'OpsJobParameters.ParametersAndEnvironment')
  for (const field of ['variable', 'references', 'inventory_credentials']) {
    assert.equal(group('input_bindings'), group(field))
  }
  assert.deepEqual(vm.cleanFormValue(form).input_bindings, input_bindings)
})

test('creating a job from a workspace resource preselects its inputs', async () => {
  for (const [type, field] of [
    ['script', 'script'],
    ['playbook', 'project']
  ]) {
    const vm = editor()
    vm.$context = { get: () => ({ type, id: 'source-id' }) }
    await job.mounted.call(vm)
    const form = vm.afterGetFormValue(vm.initial)
    assert.equal(form.execution_source, 'project')
    assert.equal(form.resource, type === 'script' ? 'script:source-id' : 'source-id')
    assert.equal(vm.cleanFormValue(form)[field], 'source-id')
    assert.equal(vm.fieldsMeta.input_bindings.el.resource, 'source-id')
    assert.equal(vm.fieldsMeta.input_bindings.el.kind, field)
    assert.equal(vm.inputs.collapsed, false)
  }
})

test('one reference picker round trips mixed references without opting into inventory credentials', async () => {
  const inventory = await component('Inventory/InventoryCreateUpdate', {
    ...Targets, ...credentials, GenericCreateUpdateForm: {}, GenericCreateUpdatePage: {},
    Required: {}, BindingSelect: {}, InventoryTargetLink: {}, TargetsEditor: {}
  })
  const inventoryVm = { $t: key => key }
  Object.assign(inventoryVm, inventory.data.call(inventoryVm))
  for (const vm of [editor(), inventoryVm]) {
    const form = vm.afterGetFormValue({
      id:'old', type:'adhoc', variable_sets:[{id:'1',name:'first'},'2'],
      credentials:[{id:'1',name:'other'}]
    })
    assert.deepEqual(credentials.bindingIds(form.references),['v:1','v:2','c:1'])
    const saved = vm.cleanFormValue({...form,references:['c:1','v:2','v:1','c:1']})
    assert.deepEqual(saved.variable_sets,['2','1'])
    assert.deepEqual(saved.credentials,['1'])
    assert.equal('references' in saved,false)
    const removed = vm.cleanFormValue({...form,references:[]})
    assert.deepEqual(removed.variable_sets,[])
    assert.deepEqual(removed.credentials,[])
  }
})

test('the variable picker reads permitted pages and adds only missing members of a group', async () => {
  const calls=[]
  const vm = {
    $hasPerm: perm => perm === 'ops.view_variableset',
    $axios:{get:async (url, {params:{offset}})=>{
      calls.push([url,offset])
      const name = ['region','token'][offset]
      return {count:2,results:[{id: String(offset),name,group:'prod',variables:[{name,secret:!!offset,value:''}]}]}
    }}
  }
  const options=await credentials.loadWorkspaceVariables(vm)
  assert.deepEqual(calls,[['/api/v1/ops/variable-sets/',0],['/api/v1/ops/variable-sets/',1]])
  assert.deepEqual(options.map(o=>o.type),['text','secret'])
  const picker=await component('Binding/BindingSelect',credentials)
  const selected={options,ids:['v:1'],update(ids){this.ids=ids}}
  selected.available=picker.computed.available.call(selected)
  selected.groups=picker.computed.groups.call(selected)
  picker.methods.add.call(selected,'group:prod')
  assert.deepEqual(selected.ids,['v:1','v:0'])
})

test('the workspace drawer creates a single variable and preserves legacy bundles and stored secrets',async()=>{
  const form=await component('VariableSet/VariableSetCreateUpdate',{
    ...credentials,GenericCreateUpdatePage:{}, Required:{required:true},VariablesEditor:{}
  })
  for(const type of ['text','secret','bundle']){
    const vm={$t:key=>key,initialType:type,groups:[]}
    Object.assign(vm,form.data.call(vm))
    const original=type==='bundle' ? [{name:'a',value:'1',secret:false},{name:'b',value:'',secret:true}]
      : [{name:'token',value:'',secret:type==='secret'}]
    const data=vm.afterGetFormValue({id:'id',name:'token',variables:original,group:'prod'})
    assert.deepEqual(vm.cleanFormValue(data).variables,original)
    if(type==='secret')assert.equal(vm.fieldsMeta.entry.el.type,'password')
    if(type!=='bundle'){
      const payload=vm.cleanFormValue({...data,entry:'new'})
      assert.deepEqual(payload.variables,[{name:'token',value:'new',secret:type==='secret'}])
      assert.equal('entry' in payload,false)
    }
  }
})

test('workspace variables use common table actions and honor each resource permission', async () => {
  const list = await component('VariableSet/VariableSetList', { ...credentials, GenericListTable: {}, ActionsFormatter: {} })
  const perms = { edit: true }
  let opened
  const vm = {
    ...list.methods, $store: { getters: { 'opsWorkspace/perms': perms } },
    $t: key => key, $hasPerm: perm => perm === 'ops.add_variableset',
    $refs: { list: { onCreate: options => { opened = options } } }
  }
  Object.assign(vm, list.data.call(vm))
  vm.createTypes = list.computed.createTypes.call(vm)
  const actions = list.computed.headerActions.call(vm)
  assert.deepEqual(actions.moreCreates.dropdown.map(item => item.name), ['text','secret'])
  actions.moreCreates.callback({ name: 'secret' })
  assert.equal(typeof opened.payload.component, 'function')
  assert.equal(vm.getActionDrawerTitle({action:'create'}), 'OpsVariableSet.Create · OpsJobParameters.Types.secret')
  const { name, value } = vm.tableConfig.columnsMeta
  assert.equal(name.formatterArgs.getRoute({row:{model:'credential'}}), 'CredentialDetail')
  assert.equal(value.formatter({type:'secret',variables:[{value:'not for display'}]}), '******')
  vm.$hasPerm = perm => perm === 'ops.add_credential'
  assert.deepEqual(list.computed.createTypes.call(vm), credentials.structuredKinds)
  perms.edit = false
  assert.deepEqual(list.computed.createTypes.call(vm), [])
})

test('the common table filters both variable APIs before sorting and paging', () => {
  const rows = [
    {name:'beta',group:'prod',type:'secret'},
    {name:'alpha',group:'production',type:'text'},
    {name:'demo',group:'test',type:'text'}
  ]
  assert.deepEqual(credentials.workspaceVariablePage(rows, '/?group__icontains=prod&order=-name&limit=1&offset=1'),
    {count:2,results:[rows[1]]})
  assert.deepEqual(credentials.workspaceVariablePage(rows, '/?search=demo|beta,prod'),
    {count:1,results:[rows[0]]})
  assert.deepEqual(credentials.workspaceVariablePage(rows, '/?type__exact=text&search=production'),
    {count:1,results:[rows[1]]})
})

test('only new built-in script projects submit editor content and Git uses its repository', async () => {
  const project = await component('Template/Playbook/PlaybookCreateUpdate', {
    ...await import('../src/utils/jms/gitProjects.js'),
    ...await import('../src/utils/jms/playbookEntry.js'),
    GenericCreateUpdatePage: {}, Required: {}, DefaultEntry: {}, CodeEditor: {},
    Variable: {}, GitUrlInput: {}, GitRefInput: {}
  })
  const vm = { $t: key => key, isUpdateMethod: () => false }
  Object.assign(vm, project.data.call(vm))
  const form = vm.afterGetFormValue({ ...vm.initial, kind: 'script', initial_content: 'print(1)' })
  const fields = vm.fieldsMeta
  fields.default_entry.on.input(['check.py'])
  assert.equal(fields.initial_content.el.options.mode, 'python')
  assert.equal(fields.initial_content.hidden(form), false)
  assert.equal(vm.cleanFormValue(form).initial_content, 'print(1)')
  const git = { ...form, source_type: 'git', default_entry: 'tools/check.py' }
  assert.equal(fields.initial_content.hidden(git), true)
  for (const field of ['kind', 'default_entry', 'variable']) {
    assert.equal(fields[field].hidden(git), true)
    assert.equal(field in vm.cleanFormValue(git), false)
    assert.equal(fields[field].hidden({ ...git, manual_config: true }), false)
  }
  const manual = vm.cleanFormValue({ ...git, manual_config: true })
  assert.equal(manual.default_entry, 'tools/check.py')
  assert.equal(manual.kind, 'script')
  let name = ''
  fields.git_url.on.change(['https://git.example.com/foo.git'], patch => { name = patch.name })
  assert.equal(name, 'foo')
  fields.name.on.input(['custom'])
  fields.git_url.on.change(['https://git.example.com/bar.git'], () => assert.fail('overwrote custom name'))
  assert.equal('initial_content' in vm.cleanFormValue(git), false)
  vm.isUpdateMethod = () => true
  const updated = vm.afterGetFormValue({ ...form, id: 'project1', kind: { value: 'script' } })
  assert.equal(fields.kind.el.disabled, true)
  assert.equal(fields.default_entry.el.project, 'project1')
  assert.equal('initial_content' in vm.cleanFormValue(updated), false)
  const managed = vm.afterGetFormValue({ ...git, id: 'project2', manifest: { version: 1 }, latest_revision: { version: 1 } })
  assert.equal(fields.default_entry.el.disabled, true)
  assert.equal(fields.kind.el.disabled, true)
  assert.equal('variable' in vm.cleanFormValue(managed), false)
  assert.equal('default_entry' in vm.cleanFormValue(managed), false)
  const classic = vm.afterGetFormValue({ ...git, id: 'project3', latest_revision: { version: 1 } })
  assert.equal(fields.default_entry.el.disabled, false)
  assert.equal(vm.cleanFormValue(classic).default_entry, 'tools/check.py')
})

test('late layout responses cannot change the runner after selecting a new project', async () => {
  const control = await component('Job/components/PlaybookEntrySelect', {
    ...await import('../src/utils/jms/playbookEntry.js')
  })
  const events = []
  let finish
  const vm = {
    ...control.data(), ...control.methods, rawValue: '', layoutUrl: 'old',
    $axios: { get: () => new Promise(resolve => { finish = resolve }) },
    $emit: (...args) => events.push(args)
  }
  const pending = vm.load('old')
  vm.layoutUrl = 'new'
  vm.$axios.get = async () => ({
    kind: 'script', default: 'run.py', entries: [{ name: 'run.py', module: 'python' }]
  })
  await vm.load('new')
  finish({ kind: 'playbook', default: 'deploy.yml', entries: [{ name: 'deploy.yml' }] })
  await pending
  assert.deepEqual(events, [['resolved', { kind: 'script', module: 'python' }]])
})

const directTargets = await component('Job/components/DirectTargets', {
  ...Targets,
  Dialog: {}, TargetSummary: {}, ExecutionTargetPicker: {}, TargetsEditor: {}, TemplateTargetsPreview: {}
})

function directPicker(modelValue = Targets.emptyDefinition()) {
  const vm = {
    ...directTargets.data(), ...directTargets.methods, modelValue,
    refs: {}, events: [], $hasPerm: () => true, $t: key => key,
    $refs: { editor: { selectedAssetRefs: () => ({ assets: {} }) } },
    $emit(event, value) { this.events.push([event, value]) }
  }
  for (const [name, getter] of Object.entries(directTargets.computed)) {
    Object.defineProperty(vm, name, { get: getter.bind(vm) })
  }
  return vm
}

test('direct targets keep edits private until confirmation and limit the summary to three names', async () => {
  const vm = directPicker()
  vm.open(['a', 'b', 'c', 'd'].map(id => ({ id, name: 'web-' + id, account: '' })))
  assert.equal(vm.canConfirm, false)
  await vm.confirm()
  assert.deepEqual(vm.events, [])
  for (const range of vm.draft.ranges) range.account = 'ops'
  assert.equal(vm.canConfirm, true)
  await vm.confirm()
  assert.deepEqual(vm.events.map(([event]) => event), ['selectedRefs', 'update:modelValue', 'change'])
  vm.refs = vm.events[0][1]
  vm.modelValue = vm.events[1][1]
  assert.equal(vm.ids.length, 4)
  assert.equal(vm.names, 'web-a · web-b · web-c')
  vm.open()
  vm.draft.ranges[0].account = 'other'
  vm.draft.ranges[1].ids.pop()
  vm.cancel()
  assert.equal(vm.events.length, 3)
  vm.open()
  assert.equal(vm.draft.ranges[0].account, 'ops')
  assert.deepEqual(vm.draft.ranges[1].ids, ['b'])
})

test('the direct preview follows the pending targets, retaining the current job source', () => {
  const form = { type: 'adhoc', execution_source: 'script', script: 's1', script_revision: 3,
    targets: { ranges: [{ kind: 'assets', ids: ['old'], account: 'ops' }] } }
  const vm = { ...preview.methods, form: { getFormValue: () => form },
    draftTargets: { ranges: [{ kind: 'assets', ids: ['a'], account: 'deploy' }] } }
  const body = vm.body(vm.values())
  assert.equal(body.script, 's1')
  assert.equal(body.script_revision, 3)
  assert.equal(body.runas, 'deploy')
  assert.deepEqual(body.targets.ranges, vm.draftTargets.ranges)
  assert.equal(form.targets.ranges[0].ids[0], 'old')
})

test('saving a selection as an inventory is deferred, retryable, and switches the job on success', async () => {
  const vm = directPicker()
  const assets = [{ id: 'a', name: 'web', account: 'deploy' }]
  const calls = []
  vm.$axios = { async post(url, data) {
    calls.push([url, data])
    if (calls.length === 1) throw new Error('duplicate')
    return { id: 'inventory' }
  } }
  vm.open(assets)
  vm.saveInventory = true
  vm.name = 'team'
  vm.cancel()
  assert.equal(calls.length, 0)
  vm.open(assets)
  assert.equal(vm.saveInventory, false)
  vm.saveInventory = true
  assert.equal(vm.canConfirm, false)
  vm.name = 'team'
  await assert.rejects(vm.confirm(), /duplicate/)
  assert.deepEqual(vm.events, [])
  assert.ok(vm.draft)
  vm.name = 'production'
  await vm.confirm()
  assert.equal(vm.draft, null)
  assert.equal(calls[1][0], Targets.INVENTORIES_URL + '?static=true')
  assert.equal(calls[1][1].name, 'production')
  assert.equal(calls[1][1].definition.ranges[0].account, 'deploy')
  assert.deepEqual(vm.events.at(-1), ['savedInventory', 'inventory'])
  const job = editor()
  const form = job.afterGetFormValue(job.initial)
  job.fieldsMeta.targets.on.savedInventory(['inventory'], patch => Object.assign(form, patch))
  assert.equal(form.target_mode, 'inventory')
  assert.equal(form.inventory, 'inventory')
  assert.equal(form.account_mode, 'inventory')
})

test('quick picker expands node members once and applies the inventory preferences only to new targets', async () => {
  const vm = targetSelection(['old'])
  const events = []
  vm.quickAction = 'upload'
  vm.$emit = (...args) => events.push(args)
  vm.setOrder(['deploy', 'ops'])
  vm.fallback = 'first_available'
  vm.$axios = {
    post: async (url, data) => {
      assert.equal(url, '/api/v1/ops/quick-accounts/')
      assert.deepEqual(data, {
        assets: ['web', 'db'], action: 'upload', accounts: ['deploy', 'ops'], fallback: 'first_available'
      })
      return {
        accounts: { web: 'deploy', db: '' }, options: { web: ['deploy'] },
        refs: { db: { name: 'Database', address: '192.0.2.1' } }
      }
    }
  }
  await vm.confirm(['web'], [{ id: 'web', name: 'Web' }], [{ assetIds: ['old', 'web', 'db'] }])
  assert.deepEqual(events, [
    ['resolving', true], ['resolving', false],
    ['confirm', [
      { id: 'web', name: 'Web', address: '', account: 'deploy' },
      { id: 'db', name: 'Database', address: '192.0.2.1', account: '' }
    ], { web: ['deploy'] }]
  ])
})

function quickAssets() {
  const vm = {
    ...quickList.data(), ...quickList.methods,
    modelValue: [], action: 'execute',
    $emit(event, value) {
      assert.equal(event, 'update:modelValue')
      this.modelValue = value
    },
    $nextTick: fn => fn()
  }
  for (const [key, get] of Object.entries(quickList.computed)) {
    Object.defineProperty(vm, key, { get })
  }
  return vm
}

test('quick assets retain unchecked rows and switch accounts without reselecting them', () => {
  const vm = quickAssets()
  vm.add([{ id: 'web', name: 'Web', account: 'deploy' }], { web: ['deploy', 'ops'] })
  assert.deepEqual([...vm.checkedInFilter], ['web'])
  vm.update(vm.modelValue[0], { checked: false })
  vm.add([{ id: 'db', name: 'Database', account: '' }], { db: ['postgres'] })
  assert.deepEqual(vm.modelValue.map(row => row.checked), [false, true])
  vm.editing = vm.modelValue[0]
  vm.choose('ops')
  assert.equal(vm.modelValue[0].account, 'ops')
  assert.equal(vm.modelValue[0].checked, false)
  vm.onlyPending = true
  vm.toggleFiltered(false)
  assert.deepEqual(vm.modelValue.map(row => row.checked), [false, false])
  vm.editing = vm.modelValue[1]
  vm.choose('postgres')
  assert.equal(vm.pending.size, 0)
})

test('bulk removal uses checked assets across the filtered pages and keeps unrelated accounts', () => {
  const vm = quickAssets()
  vm.pageSize = 1
  vm.add([
    { id: 'a', name: 'Web 1', account: 'ops' },
    { id: 'b', name: 'Web 2', account: 'ops' },
    { id: 'c', name: 'Web 3', account: '' },
    { id: 'd', name: 'Database', account: 'admin' }
  ], { a: ['ops'], b: ['ops'], c: ['deploy'], d: ['admin'] })
  vm.update(vm.modelValue[1], { checked: false })
  vm.query = 'web'
  vm.page = 1
  assert.equal(vm.visible.length, 1)
  assert.deepEqual([...vm.checkedInFilter], ['a', 'c'])
  vm.remove(vm.checkedInFilter)
  assert.deepEqual(vm.ids, ['b', 'd'])
  assert.deepEqual(vm.options, { b: ['ops'], d: ['admin'] })
  assert.equal(vm.checkedInFilter.size, 0)
  vm.query = ''
  vm.toggleFiltered(true)
  vm.remove(vm.checkedInFilter)
  assert.deepEqual(vm.ids, [])
  assert.deepEqual(vm.options, {})
})

test('clearing pending quick assets respects the filter and leaves valid accounts intact', () => {
  const vm = quickAssets()
  vm.add([
    { id: 'a', name: 'Web 1', account: 'ops' },
    { id: 'b', name: 'Web 2', account: 'old' },
    { id: 'c', name: 'Database', account: '' }
  ], { a: ['ops'], b: ['ops'], c: ['admin'] })
  assert.deepEqual([...vm.pending], ['b', 'c'])
  vm.query = 'web'
  vm.remove(vm.pendingInFilter)
  assert.deepEqual(vm.ids, ['a', 'c'])
  vm.query = ''
  vm.remove(vm.pendingInFilter)
  assert.deepEqual(vm.ids, ['a'])
  assert.deepEqual(vm.options, { a: ['ops'] })
})

test('a stale account refresh cannot replace upload choices or silently reassign a host', async () => {
  const command = Promise.withResolvers()
  const vm = quickAssets()
  vm.add([{ id: 'web', account: 'deploy' }], { web: ['deploy'] })
  vm.$axios = { post: (_, data) => data.action === 'execute'
    ? command.promise : Promise.resolve({ options: { web: ['ops'] } }) }
  const rows = vm.modelValue
  const first = vm.refresh()
  vm.action = 'upload'
  await vm.refresh()
  command.resolve({ options: { web: ['deploy'] } })
  await first
  assert.deepEqual(vm.options, { web: ['ops'] })
  assert.equal(vm.modelValue, rows)
  assert.equal(vm.modelValue[0].account, 'deploy')
  assert.deepEqual([...vm.pending], ['web'])
})

test('quick selections keep three distinct manual groups by user, organization and workspace', (t) => {
  const storage = new Map()
  const previous = globalThis.window
  globalThis.window = { localStorage: { getItem: key => storage.get(key), setItem: (key,value) => storage.set(key,value) } }
  t.after(() => { if (previous) globalThis.window = previous; else delete globalThis.window })
  const key = recent.selectionKey('me', 'org', 'personal')
  const row = id => ({ id, name: id, account: 'ops', checked: true, address: 'not stored', secret: 'never' })
  for (const id of ['web','db','cache','edge']) recent.rememberSelection(key,[row(id)])
  recent.rememberSelection(key,[{...row('db'), account: 'deploy'}])
  const groups = recent.recentSelections(key)
  assert.deepEqual(groups.map(g => g[0].id), ['db','edge','cache'])
  assert.deepEqual(groups[0], [{ id: 'db', name: 'db', account: 'deploy', checked: true }])
  for (const scope of [['me','org','team'], ['me','other','personal'], ['other','org','personal'], ['', 'org','personal']]) {
    assert.deepEqual(recent.recentSelections(recent.selectionKey(...scope)), [])
  }
  storage.set(key,'not JSON')
  assert.deepEqual(recent.recentSelections(key), [])
})

test('recent restore rechecks action grants, uses fresh references and never replaces a revoked username', async () => {
  const vm = quickAssets()
  vm.$store = { state: { opsWorkspace: { orgId:'org', currentRef:'team' } }, getters: { currentUser: {id:'me'} } }
  vm.action = 'upload'
  const group = ['web','db','gone'].map(id => ({ id, name: id, account: 'ops', checked: id !== 'db' }))
  vm.recent = [group]
  const calls = []
  vm.$emit = (event, value) => { calls.push(event); if (event === 'update:modelValue') vm.modelValue = value }
  vm.$message = {warning: () => calls.push('warning')}
  vm.$t = key => key
  vm.$axios = { post: async (url,data) => {
    assert.equal(url, '/api/v1/ops/quick-accounts/')
    assert.deepEqual(data, {assets: ['web','db','gone'], action: 'upload', accounts: []})
    return { options: {web:['root'],db:['ops']}, refs: {web:{name:'Web'},db:{name:'DB'}} }
  } }
  const stale = vm.restore(group)
  vm.$store.state.opsWorkspace.currentRef = 'personal'
  await stale
  assert.deepEqual(vm.modelValue, [])
  vm.$store.state.opsWorkspace.currentRef = 'team'
  await vm.restore(group)
  assert.deepEqual(vm.modelValue, [
    {id:'web',name:'Web',account:'',checked:true},
    {id:'db',name:'DB',account:'ops',checked:false}
  ])
  assert.deepEqual([...vm.pending], ['web'])
  assert.deepEqual(calls, ['resolving','resolving','resolving','warning','update:modelValue','resolving'])
})

const groupDialog = await component('Inventory/components/InventoryGroups', {
  ...Targets, ...rows, Dialog: {}, TargetPicker: {}
})

test('manual and imported groups use only existing assets, preserving overlaps and previous membership', async () => {
  const definition = { groups: [{name:'prod',assets:['db']}], ranges: [{group:'prod', ids:['web','db']}] }
  const vm = {
    ...groupDialog.data.call({definition}), ...groupDialog.methods,
    assets: [{value:'db'}, {value:'web'}], $t: k => k
  }
  for (const [key, get] of Object.entries(groupDialog.computed)) Object.defineProperty(vm,key,{get})
  vm.add('app',['db'])
  vm.mode = 'labels'
  vm.selected = ['east','missing']
  vm.remember([{value:'east',label:'env:prod'}, {value:'missing',label:'empty'}])
  const warnings = []
  vm.$message = { warning: text => warnings.push(text) }
  vm.$axios = { post: async (url, body) => {
    assert.equal(url, Targets.INVENTORIES_URL + 'resolve-' + vm.mode + '/')
    const [id] = body[vm.mode]
    return {assets: id === 'missing' ? [] : [{id:'web'}, {id:'outside'}]}
  } }
  await vm.load()
  assert.equal(warnings.length, 1)
  vm.mode = 'nodes'
  vm.selected = ['node']
  vm.remember([{value:'node',label:'/nodes/Blue West'}])
  await vm.load()
  let saved
  vm.$emit = (event, data) => { assert.equal(event,'save'); saved = data }
  vm.groups[0].name = 'all'
  vm.save()
  assert.equal(saved, undefined)
  vm.groups[0].name = 'app'
  assert.equal(vm.errors[1],'duplicate')
  vm.groups[0].name = 'old'
  vm.save()
  assert.deepEqual(saved, {
    previous_groups:[{name:'prod',assets:['db','web']}],
    groups:[{original:'prod', name:'old',assets:['db','web']},{name:'app',assets:['db']},
      {name:'prod_2',assets:['web']},{name:'Blue_West',assets:['web']}]
  })
})
