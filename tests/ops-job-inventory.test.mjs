import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { parse } from '@vue/compiler-sfc'
import * as Targets from '../src/utils/jms/targets.js'
import * as rows from '../src/views/ops/Inventory/components/targetRows.js'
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
  UserAssetSelectDialog: {},
  ResourceSelectDialog: {}
})

const job = await component('Job/JobUpdateCreate', {
  Targets,
  ...jobSource,
  Select2: {},
  ...runOptions,
  ...credentials,
  GenericCreateUpdatePage: {},
  VariableHelpDialog: {},
  Variable: {},
  CodeEditor: {},
  i18n: { t: (key) => key },
  RUN_OPTION_FIELD_NAMES: [],
  runOptionFieldsMeta: () => ({}),
  InventorySelect: {},
  Required: { required: true },
  TargetRanges: {},
  TargetsEditor: {},
  EnvironmentBindings: {},
  TemplateTargetsPreview: {},
  RevisionPinSelect: {},
  InheritedParameters: {},
  BindingSelect: {},
  PlaybookEntrySelect: {},
  AssetSelect: {},
  LoadTemplateLink: {},
  interval: {},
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
  InventoryCreateUpdate: {}
})

function editor(hasPerm = () => true) {
  const vm = {
    ...job.methods,
    $hasPerm: hasPerm,
    $route: {},
    $t: (key) => key,
    $store: { getters: { 'opsWorkspace/perms': {} } },
    $axios: { get: async () => ({ groups: ['web'] }) }
  }
  return Object.assign(vm, job.data.call(vm))
}

test('new jobs select an inventory once and preview the same targets they save', async () => {
  const vm = editor()
  const form = vm.afterGetFormValue(vm.initial)
  const fields = vm.fields.find(([title]) => title === 'OpsInventory.Targets')[1]
  const visible = () => fields.filter((name) => !vm.fieldsMeta[name].hidden(form))
  assert.deepEqual(visible(), ['inventory'])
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
  select.onCreated({ id: 'prod' })
  await Promise.resolve()
  assert.equal(select.creating, false)
  assert.deepEqual(visible(), ['inventory', 'target_preview'])
  assert.equal(vm.inventoryId, 'prod')
  Object.assign(form, { inventory_revision: 2, runas: 'root', target_group: 'stale' })
  const saved = vm.cleanFormValue(form)
  const body = preview.methods.body(form)
  for (const data of [saved, body]) {
    assert.equal(data.inventory, 'prod')
    assert.equal(data.inventory_revision, 2)
    assert.equal(data.account_mode, 'inventory')
    for (const key of [
      'assets',
      'nodes',
      'runas',
      'runas_policy',
      'account_overrides',
      'target_group'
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
  assert.equal('target_group' in saved, false)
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
  switchTo('inline')
  const saved = vm.cleanFormValue(form)
  assert.equal(saved.target_group, 'web')
  assert.equal(saved.account_mode, 'uniform')
  assert.equal(saved.runas, 'ops')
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

test('new inventories require targets and a default or range username', async () => {
  const inventory = await component('Inventory/InventoryCreateUpdate', {
    ...Targets,
    ...credentials,
    GenericCreateUpdateForm: {},
    GenericCreateUpdatePage: {},
    Required: {},
    BindingSelect: {},
    DefinitionWithPreview: {}
  })
  const vm = { $t: (key) => key }
  Object.assign(vm, inventory.data.call(vm))
  const check = (value) =>
    vm.fieldsMeta.definition.rules[0].validator({}, value, (error) => error?.message)
  assert.equal(check({ vars: { a: 'b' } }), 'OpsInventory.NoTargets')
  assert.equal(check({ assets: ['host'] }), 'UsernamePlaceholder')
  assert.equal(check({ assets: ['host'], default_account: 'ops' }), undefined)
  assert.equal(check({ ranges: [{ kind: 'assets', ids: ['host'], account: 'ops' }] }), undefined)
  vm.afterGetFormValue({ id: 'legacy' })
  assert.equal(check({ assets: ['host'] }), undefined)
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
  for (const name of ['script_revision', 'inventory_revision', 'variable', 'timeout', 'comment']) {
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
  for (const name of ['inventory_revision', 'references', 'timeout']) {
    assert.equal(folded(name), false, name)
  }
  assert.equal(folded('comment'), true)
  vm.afterGetFormValue({ id: 'job', type: 'adhoc', timeout: -1, comment: 'note' })
  assert.equal(folded('timeout'), true)
  assert.equal(folded('comment'), false)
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

test('the basic username follows the inventory into previews and the save payload', async () => {
  const form = await component('Inventory/InventoryCreateUpdate', {
    ...Targets,
    ...credentials,
    GenericCreateUpdateForm: {},
    GenericCreateUpdatePage: {},
    Required: {},
    BindingSelect: {},
    DefinitionWithPreview: {}
  })
  const vm = { $t: (key) => key }
  Object.assign(vm, form.data.call(vm))
  const loaded = vm.afterGetFormValue({
    id: 'test',
    definition: { default_account: 'deploy', assets: ['web'] }
  })
  assert.equal(loaded.default_account, 'deploy')
  const clean = vm.cleanFormValue({ ...loaded, default_account: ' ops ' })
  assert.equal('default_account' in clean, false)
  assert.equal(clean.definition.default_account, 'ops')
  const preview = await component('Inventory/components/DefinitionWithPreview', {
    TargetsEditor: {},
    TargetsPreview: {}
  })
  const emitted = []
  const ctx = {
    ...preview.methods,
    modelValue: loaded.definition,
    form: { model: { default_account: 'ops' } },
    $emit: (name, value) => emitted.push(value),
    refreshPreview() {}
  }
  ctx.defaultAccount = preview.computed.defaultAccount.call(ctx)
  preview.watch.defaultAccount.call(ctx, ctx.defaultAccount)
  assert.deepEqual(emitted[0], clean.definition)
})

test('inventory rows show the current default as a hint without assigning an account', async () => {
  const ranges = rangeEditor
  const vm = {
    inventory: true,
    modelValue: [rows.newTarget(), rows.newTarget({ account: 'mysql' })],
    defaultAccount: ' root ',
    $t: (key, params) => (params ? [key, params.account] : key)
  }
  const hint = () => ranges.computed.accountPlaceholder.call(vm)
  const asset = rows.newTarget({ ids: ['web'] })
  vm.accountPlaceholder = hint()
  vm.hasRangeAccounts = true
  vm.resolvedAccounts = { web: 'ops' }
  assert.deepEqual(ranges.methods.accountHint.call(vm, asset), [
    'OpsInventory.RangeAccountPlaceholder',
    'ops'
  ])
  vm.resolvedAccounts = {}
  assert.equal(ranges.methods.accountHint.call(vm, asset), 'OpsInventory.OptionalAccount')
  vm.hasRangeAccounts = false
  assert.deepEqual(ranges.methods.accountHint.call(vm, asset), hint())
  assert.deepEqual(hint(), ['OpsInventory.DefaultAccountPlaceholder', 'root'])
  vm.defaultAccount = 'deploy'
  assert.deepEqual(hint(), ['OpsInventory.DefaultAccountPlaceholder', 'deploy'])
  vm.defaultAccount = '  '
  assert.equal(hint(), 'OpsInventory.OptionalAccount')
  assert.deepEqual(
    vm.modelValue.map((row) => row.account),
    ['', 'mysql']
  )
  vm.inventory = false
  vm.defaultAccount = 'deploy'
  assert.equal(hint(), 'OpsInventory.OptionalAccount')
  vm.overrides = true
  assert.equal(hint(), 'Username')
})

test('run options keep scope visible and expose preconfigured advanced settings', async () => {
  const dialog = await component('Job/JobRunOptionsDialog', {
    Dialog: {},
    AutoDataForm: {},
    ...runOptions,
    RUN_OPTION_FIELD_NAMES: Object.keys(runOptions.RUN_OPTION_FIELDS),
    runOptionFieldsMeta: () => ({})
  })
  const settings = (run_options) =>
    dialog.data.call({ item: { type: 'playbook', run_options }, $t: (key) => key })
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
  assert.deepEqual(visible(), ['execution_source', 'resource', 'playbook_entry'])
  assert.equal(playbook.type, 'playbook')
  assert.equal(playbook.project, 'deploy')
  assert.equal(playbook.args, '')
  assert.equal(playbook.script, null)
  form.project_revision = 3
  const script = select('script:health')
  assert.equal(script.project_revision, null)
  assert.equal('resource' in script, false)
  assert.deepEqual(visible(), ['execution_source', 'resource'])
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

test('grouping switches keep targets and account order and require confirmation to remove groups', async () => {
  const editor = await component('Inventory/components/TargetsEditor', {
    ...rows,
    ...Targets,
    TargetRanges: {},
    TargetVariableSection: {},
    VariablesEditor: {},
    toRaw: (v) => v
  })
  const model = Targets.normalizeDefinition({
    ranges: [
      { kind: 'labels', ids: ['x'], account: 'ops', group: 'web' },
      { kind: 'assets', ids: ['y'], account: 'user' }
    ],
    groups: [{ name: 'web', vars: { port: 80 } }]
  })
  const vm = {
    ...editor.methods,
    state: rows.targetState(model, true),
    $emit() {},
    $t: (k) => k,
    $confirm: async () => {
      throw new Error('cancel')
    },
    get result() {
      return editor.computed.result.call(this)
    },
    get groups() {
      return editor.computed.groups.call(this)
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
  async function render(compact, expanded = false) {
    const app = createSSRApp(
      {
        ...panel,
        created() {
          this.expanded = expanded
        }
      },
      { preview, compact }
    )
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
    get modelValue() {
      return state.rows
    },
    get selectedAssets() {
      return rangeEditor.computed.selectedAssets.call(this)
    },
    get visibleRows() {
      return rangeEditor.computed.visibleRows.call(this)
    },
    emitRows(list) {
      rows.updateTargetRows(state, list)
    }
  }
  vm.addAssets([...ids.slice(0, 10), ids[0]], [{ id: ids[0], name: 'web', address: '10.0.0.1' }])
  assert.equal(vm.assetLabel(state.rows[0]), 'web (10.0.0.1)')
  vm.update(0, { group: 'web', account: 'deploy' })
  state.grouped = true
  vm.addAssets(ids, [{ value: ids[10], name: 'team-host' }])
  assert.equal(vm.page, 2)
  assert.equal(vm.visibleRows[0].index, 10)
  assert.equal(vm.assetLabel(vm.visibleRows[0].row), 'team-host')
  assert.equal(state.rows.length, 65)
  assert.equal(vm.canSelect({ id: ids[0] }), false)
  assert.equal(vm.canSelect({ id: 'different' }), true)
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
  vm.remove(10)
  assert.equal(vm.canSelect({ id: ids[10] }), true)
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

test('dynamic ranges can be reordered across individual asset rows without moving them', () => {
  const vm = {
    ...rangeEditor.methods,
    inventory: true,
    pageSize: 10,
    modelValue: [
      rows.newTarget({ kind: 'nodes', ids: ['node'] }),
      rows.newTarget({ ids: ['asset'] }),
      rows.newTarget({ kind: 'labels', ids: ['prod'] })
    ],
    get movable() {
      return rangeEditor.computed.movable.call(this)
    },
    emitRows(value) {
      this.modelValue = value
    }
  }
  vm.move(2, -1)
  assert.deepEqual(
    vm.modelValue.map((r) => r.kind),
    ['labels', 'assets', 'nodes']
  )
  vm.add('selector')
  assert.equal(vm.modelValue.at(-1).kind, 'selector')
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

test('the inventory renders a page of individual asset names, account hints and separate add buttons', async () => {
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
  const app = createSSRApp(
    { ...rangeEditor, render },
    { inventory: true, modelValue, defaultAccount: 'deploy' }
  )
  app.config.globalProperties.$t = (key, params) => params?.account || key
  app.component('ElButton', (_, { slots }) => h('button', slots.default?.()))
  app.component('ElInput', (props) => h('input', { placeholder: props.placeholder }))
  for (const name of ['ElSwitch', 'ElOption', 'ElSelect', 'ElAutocomplete', 'ElTag']) {
    app.component(name, () => null)
  }
  app.component('ElCheckbox', () => h('input', { type: 'checkbox' }))
  app.component('ElPagination', () => h('nav'))
  const html = await renderToString(app)
  assert.equal(html.match(/type="checkbox"/g).length, 10)
  assert.match(html, /OpsInventory.RequiredAsset/)
  assert.match(html, /web-asset-9/)
  assert.doesNotMatch(html, /web-asset-10/)
  assert.equal(html.match(/placeholder="deploy"/g).length, 10)
  assert.match(html, /AddAsset.*AddNode.*OpsInventory.AddTags/)
  assert.match(html, /<nav/)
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
  const closed = await render({})
  assert.match(closed, /aria-expanded="false"/)
  assert.match(closed, />right</)
  assert.match(await render({ hasValues: true }), />down</)
  assert.match(await render({ invalid: true }), /aria-expanded="true"/)
  const vm = { expanded: false }
  section.watch.invalid.call(vm, true)
  assert.equal(vm.expanded, true)
  section.watch.invalid.call(vm, false)
  assert.equal(vm.expanded, true)
})

test('a script job exposes parameter sources separately from execution environment', () => {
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
  assert.notEqual(group('input_bindings'), group('references'))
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
    Required: {}, BindingSelect: {}, DefinitionWithPreview: {}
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
