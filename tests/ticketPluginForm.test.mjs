import test from 'node:test'
import assert from 'node:assert/strict'
import { compileFunction } from 'node:vm'
import { getTicketPlugin, configurePluginField } from '../src/views/tickets/plugins/registry.js'
import { reactive, toRaw } from 'vue'
import resourceAvailability from '../src/views/tickets/plugins/resourceAvailability.js'
import savedForm from '../src/views/tickets/plugins/savedForm.js'
import { buildRequestPayload } from '../src/views/tickets/plugins/form.js'

test('direct entry falls back to an available organization before current organization is set', async () => {
  const vm = await createAccountForm(async () => [])
  vm.currentOrg = null
  await vm.configure()
  assert.equal(vm.initial.org_id, 'org-1')
  assert.equal(vm.selectedOrgId, 'org-1')
  assert.equal(vm.formReady, true)
})

test('boolean and multiple-choice fields keep their types through the generic form', async () => {
  const vm = await createAccountForm(async () => [])
  vm.plugins.push({
    type: 'example',
    fields: [
      { name: 'enabled', type: 'boolean', required: true },
      { name: 'scopes', type: 'multiple_choice', choices: [{ value: 'one', label: 'One' }] }
    ]
  })
  vm.selectedType = 'example'
  await vm.configure()
  assert.equal(vm.fieldsMeta.param_enabled.type, 'switch')
  assert.equal(vm.fieldsMeta.param_scopes.el.multiple, true)
  assert.equal(vm.initial.param_enabled, false)
  assert.deepEqual(vm.initial.param_scopes, [])
  assert.deepEqual(vm.cleanFormValue({ ...vm.initial, param_scopes: ['one'] }).request_data, {
    enabled: false,
    scopes: ['one']
  })
})

test('multiple account fields load independently and discard responses after organization changes', async () => {
  const requests = []
  const vm = await createAccountForm((url, config) => {
    if (url.includes('/workflows/')) return Promise.resolve([])
    return new Promise((resolve) => requests.push({ config, resolve }))
  })
  vm.plugins.push({
    type: 'example',
    fields: [
      { name: 'source', resource: 'asset', type: 'string' },
      { name: 'target', resource: 'asset', type: 'string' },
      { name: 'reader', resource: 'account', depends_on: 'source', type: 'string' },
      { name: 'writers', resource: 'account', depends_on: 'target', type: 'list', max_length: 2 }
    ]
  })
  vm.selectedType = 'example'
  await vm.configure()
  const values = { ...vm.initial }
  const update = (patch) => Object.assign(values, patch)
  const source = vm.fieldsMeta.param_source.on.change(['asset-a'], update)
  const target = vm.fieldsMeta.param_target.on.change(['asset-b'], update)
  assert.deepEqual(requests[0].config.params, {
    org_id: 'org-1',
    field: 'reader',
    source: 'asset-a'
  })
  assert.deepEqual(requests[1].config.params, {
    org_id: 'org-1',
    field: 'writers',
    target: 'asset-b'
  })
  requests[1].resolve(['writer'])
  requests[0].resolve(['reader'])
  await Promise.all([source, target])
  assert.equal(vm.fieldsMeta.param_reader.el.multiple, false)
  assert.equal(vm.fieldsMeta.param_writers.el.multipleLimit, 2)
  assert.deepEqual(vm.fieldsMeta.param_reader.el.options, [{ value: 'reader', label: 'reader' }])
  assert.deepEqual(vm.fieldsMeta.param_writers.el.options, [{ value: 'writer', label: 'writer' }])
  const stale = vm.fieldsMeta.param_source.on.change(['asset-c'], update)
  await vm.fieldsMeta.org_id.on.change(['org-2'], update)
  requests[2].resolve(['stale'])
  await stale
  assert.deepEqual(vm.fieldsMeta.param_reader.el.options, [])
  assert.deepEqual(vm.fieldsMeta.param_writers.el.options, [])
  assert.equal(values.param_reader, '')
  assert.deepEqual(values.param_writers, [])
})

test('a plugin requiring an unavailable custom form never exposes a partial generic form', async () => {
  const vm = await createAccountForm(async () => [])
  vm.plugins.push({ type: 'example', custom_form: true, fields: [] })
  vm.selectedType = 'example'
  await vm.configure()
  assert.equal(vm.formReady, false)
  assert.equal(vm.plugin.form, undefined)
})

test('plugin submission includes only declared parameters and preserves literal file paths', () => {
  const payload = buildRequestPayload(
    {
      type: 'file_transfer',
      fields: [
        { name: 'paths', type: 'list', required: true },
        { name: 'duration', type: 'integer' },
        { name: 'optional', type: 'string' }
      ]
    },
    {
      title: 'Download',
      org_id: 'org',
      workflow_id: 'flow',
      param_paths: ' /tmp/a,b.txt\n\n/tmp/c.txt ',
      param_duration: 600,
      param_optional: '',
      applicant: 'someone-else',
      param_secret: 'must-not-send'
    }
  )
  assert.deepEqual(payload, {
    type: 'file_transfer',
    title: 'Download',
    org_id: 'org',
    workflow_id: 'flow',
    comment: '',
    request_data: { paths: ['/tmp/a,b.txt', '/tmp/c.txt'], duration: 600 }
  })
})

async function createAccountForm(get) {
  const { readFile } = await import('node:fs/promises')
  const { parse } = await import('@vue/compiler-sfc')
  const source = await readFile(
    new URL('../src/views/tickets/plugins/Create.vue', import.meta.url),
    'utf8'
  )
  const script = parse(source)
    .descriptor.script.content.replace(/^import .*$/gm, '')
    .replace('export default', 'return')
  // eslint-disable-next-line no-new-func -- Execute the local SFC script in this isolated test harness.
  const component = new Function(
    'mapGetters',
    'mapState',
    'GenericCreateUpdatePage',
    'IBox',
    'Select2',
    'Required',
    'RequiredChange',
    'getTicketPlugin',
    'configurePluginField',
    'getTicketTypeLabel',
    'buildRequestPayload',
    'toSafeLocalDateStr',
    'resourceAvailability',
    'savedForm',
    'BasicTree',
    'TicketTransferFiles',
    'TicketWorkflowSelect',
    'TicketAttachmentUpload',
    'TicketTemplateBar',
    script
  )(
    () => ({}),
    () => ({}),
    {},
    {},
    {},
    {},
    {},
    getTicketPlugin,
    configurePluginField,
    () => '',
    buildRequestPayload,
    (value) => `local:${value}`,
    resourceAvailability,
    savedForm,
    {},
    {},
    {},
    {},
    {}
  )
  const vm = reactive({
    ...resourceAvailability.data(),
    ...savedForm.data(),
    ...component.data(),
    $t: (key) => key,
    $axios: { get },
    currentOrg: { id: 'org-1' },
    organizations: [{ id: 'org-1', name: 'Default' }]
  })
  Object.assign(
    vm,
    Object.fromEntries(
      Object.entries({
        ...resourceAvailability.methods,
        ...savedForm.methods,
        ...component.methods
      }).map(([key, method]) => [key, method.bind(vm)])
    )
  )
  for (const [key, getter] of Object.entries({ ...savedForm.computed, ...component.computed })) {
    Object.defineProperty(vm, key, { get: getter.bind(vm) })
  }
  vm.selectedType = 'change_secret'
  vm.plugins = [
    {
      type: 'change_secret',
      fields: [
        { name: 'asset', resource: 'asset', type: 'string', required: true },
        {
          name: 'secret_type',
          type: 'choice',
          default: 'password',
          choices: [{ value: 'password' }, { value: 'ssh_key' }]
        },
        {
          name: 'accounts',
          resource: 'account',
          depends_on: 'asset',
          type: 'list',
          required: true
        },
        { name: 'paths', type: 'list' }
      ]
    }
  ]
  await vm.configure()
  return vm
}

test('account picker resets with asset/organization and ignores obsolete requests', async () => {
  const requests = []
  const vm = await createAccountForm((url, config) => {
    if (url.includes('/workflows/')) return Promise.resolve([])
    return new Promise((resolve) => requests.push({ url, config, resolve }))
  })
  const form = { ...vm.initial }
  const update = (value) => Object.assign(form, value)
  const accounts = vm.fieldsMeta.param_accounts
  assert.deepEqual(form.param_accounts, [])
  assert.equal(accounts.el.disabled, true)
  assert.equal(vm.fieldsMeta.param_paths.el.type, 'textarea')
  assert.equal(vm.fieldsMeta.param_paths.helpText, 'TicketOneItemPerLine')
  assert.equal(accounts.helpTextFormatter(), '')
  assert.equal(accounts.el.placeholder, 'TicketSelectAssetFirst')
  const first = vm.fieldsMeta.param_asset.on.change(['asset-1'], update)
  assert.equal(accounts.el.disabled, true)
  const second = vm.fieldsMeta.param_asset.on.change(['asset-2'], update)
  requests[1].resolve(['root', 'name,with,commas'])
  await second
  requests[0].resolve(['old-asset-account'])
  await first
  assert.deepEqual(
    accounts.el.options.map((item) => item.value),
    ['root', 'name,with,commas']
  )
  assert.equal(accounts.el.disabled, false)
  assert.equal(accounts.el.placeholder, accounts.label)
  assert.equal(accounts.helpTextFormatter(), '')
  assert.deepEqual(requests[1].config.params, {
    org_id: 'org-1',
    field: 'accounts',
    asset: 'asset-2',
    secret_type: 'password'
  })
  form.param_accounts = ['name,with,commas']
  assert.deepEqual(vm.cleanFormValue(form).request_data.accounts, ['name,with,commas'])
  const pending = vm.fieldsMeta.param_asset.on.change(['asset-3'], update)
  await vm.fieldsMeta.org_id.on.change(['org-2'], update)
  requests[2].resolve(['stale-org-account'])
  await pending
  assert.deepEqual(accounts.el.options, [])
  assert.deepEqual(form.param_accounts, [])
  assert.equal(accounts.el.disabled, true)
  assert.equal(vm.selectedOrgId, 'org-2')
  assert.equal(accounts.el.placeholder, 'TicketSelectAssetFirst')
  assert.equal(accounts.helpTextFormatter(), '')
})

test('empty or failed account loads cannot retain old selections and can be retried', async () => {
  let fail = true
  const vm = await createAccountForm(async (url) => {
    if (url.includes('/workflows/')) return []
    if (fail) throw new Error('Network error')
    return []
  })
  const form = { ...vm.initial, param_accounts: ['old-account'] }
  const update = (value) => Object.assign(form, value)
  await vm.loadAccountOptions(vm.accountFields[0], 'asset', update)
  assert.deepEqual(form.param_accounts, [])
  assert.equal(vm.accountStates.accounts.failed, true)
  assert.equal(vm.fieldsMeta.param_accounts.el.disabled, false)
  assert.equal(vm.fieldsMeta.param_accounts.helpTextFormatter(), 'TicketAccountsLoadFailed')
  fail = false
  await vm.loadAccountOptions(vm.accountFields[0], 'asset', update)
  assert.equal(vm.accountStates.accounts.failed, false)
  assert.equal(vm.fieldsMeta.param_accounts.helpTextFormatter(), 'TicketNoAssetAccounts')
  await vm.loadAccountOptions(vm.accountFields[0], '', update)
  assert.equal(vm.fieldsMeta.param_accounts.el.disabled, true)
})

test('duration fields reuse validity translations and distinguish approval-only requests', async () => {
  const vm = await createAccountForm(async () => [])
  const duration = {
    name: 'duration',
    type: 'integer',
    label: 'Validity (seconds)',
    help_text: 'Plugin duration help',
    min: 60,
    max: 86400,
    default: 3600
  }
  for (const type of ['view_secret', 'download_replay', 'file_transfer', 'custom']) {
    vm.plugins.push({
      type,
      execution_mode: type === 'file_transfer' ? 'approval_only' : 'automatic',
      fields: [duration]
    })
    vm.selectedType = type
    await vm.configure()
    const meta = vm.fieldsMeta.param_duration
    assert.equal(meta.label, type === 'view_secret' ? 'TicketSecretDuration' : 'WFFieldValidity')
    assert.equal(
      meta.helpText,
      type === 'view_secret'
        ? 'TicketSecretDurationHelp'
        : type === 'download_replay'
          ? 'TicketReplayDurationHelp'
          : type === 'custom'
            ? duration.help_text
            : 'TicketApprovalDurationHelp'
    )
    assert.deepEqual(meta.el, { min: 60, max: 86400, precision: 0 })
    assert.equal(vm.initial.param_duration, 3600)
  }
})

test('session picker labels recordings but submits only the UUID and resets across organizations', async () => {
  const vm = await createAccountForm(async () => [])
  vm.plugins.push({
    type: 'download_replay',
    fields: [{ name: 'session', resource: 'session', type: 'string', required: true }]
  })
  vm.selectedType = 'download_replay'
  await vm.configure()
  const picker = vm.fieldsMeta.param_session
  assert.equal(picker.component, vm.fieldsMeta.org_id.component)
  assert.equal(picker.el.multiple, false)
  assert.equal(picker.el.disabled, false)
  assert.equal(picker.label, 'Session')
  assert.equal(picker.el.placeholder, 'TicketSelectSession')
  assert.equal(picker.helpText, 'TicketSelectSessionHelp')
  assert.equal(
    picker.el.ajax.url,
    '/api/v1/tickets/ticket-types/download_replay/options/?org_id=org-1&field=session'
  )
  const session = {
    id: 'f8ad3549-932f-46d7-8d52-c1943487b733',
    asset: 'Production database',
    account: 'root',
    user: 'alice',
    date_start: '2026-09-29T01:02:03Z'
  }
  const option = picker.el.ajax.transformOption(session)
  assert.equal(option.value, session.id)
  for (const text of [
    session.asset,
    session.account,
    session.user,
    `local:${session.date_start}`
  ]) {
    assert.ok(option.label.includes(text), `session label must include ${text}`)
  }
  const form = { ...vm.initial, param_session: option.value }
  assert.deepEqual(vm.cleanFormValue(form).request_data, { session: session.id })

  const update = (value) => Object.assign(form, value)
  form.org_id = 'org-2'
  await vm.fieldsMeta.org_id.on.change(['org-2'], update)
  assert.equal(form.param_session, '')
  assert.equal(vm.selectedOrgId, 'org-2')
  assert.equal(
    picker.el.ajax.url,
    '/api/v1/tickets/ticket-types/download_replay/options/?org_id=org-2&field=session'
  )
  form.param_session = 'bbf72d94-f00e-4134-af64-2c7349d0e687'
  assert.deepEqual(vm.cleanFormValue(form).request_data, { session: form.param_session })
  await vm.fieldsMeta.org_id.on.change([''], update)
  assert.equal(form.param_session, '')
  assert.equal(picker.el.disabled, true)
})

test('file transfer form keeps path guidance on demand and preserves request payloads', async () => {
  const vm = await createAccountForm(async () => [])
  vm.plugins.push({
    type: 'file_transfer',
    execution_mode: 'automatic',
    fields: [
      {
        name: 'direction',
        type: 'choice',
        required: true,
        choices: [
          { value: 'upload', label: 'Server upload' },
          { value: 'download', label: 'Server download' }
        ]
      },
      { name: 'paths', type: 'list', required: true },
      { name: 'duration', type: 'integer', min: 60, max: 86400, default: 3600 }
    ]
  })
  vm.selectedType = 'file_transfer'
  await vm.configure()
  assert.equal(vm.fieldsMeta.param_paths.label, 'TicketTransferFilePath')
  assert.equal(vm.plugin.summary, undefined)
  assert.equal(vm.fieldsMeta.param_paths.helpText, '')
  assert.equal(vm.fieldsMeta.param_paths.helpTip, 'TicketTransferExactPathsHelp')
  assert.equal(vm.fieldsMeta.param_paths.el.placeholder, 'TicketTransferPathExample')
  assert.equal(vm.fieldsMeta.param_duration.helpText, 'TicketTransferExecutionDurationHelp')
  assert.deepEqual(vm.fieldsMeta.param_direction.el.options, [
    { value: 'upload', label: 'Upload' },
    { value: 'download', label: 'Download' }
  ])
  const payload = vm.cleanFormValue({
    ...vm.initial,
    param_direction: 'download',
    param_paths: '/var/log/a'
  })
  assert.equal(payload.request_data.direction, 'download')
  assert.deepEqual(payload.request_data.paths, ['/var/log/a'])
  assert.equal(payload.request_data.duration, 3600)
})

test('file transfer preserves each direction draft, submits only active fields and resets on organization changes', async () => {
  const vm = await createAccountForm(async () => [])
  vm.$t = (key, params) => (params ? `${key}:${params.action}` : key)
  vm.plugins.push({
    type: 'file_transfer',
    execution_mode: 'external',
    fields: [
      {
        name: 'direction',
        type: 'choice',
        required: true,
        choices: [{ value: 'upload' }, { value: 'download' }]
      },
      { name: 'files', type: 'list' },
      { name: 'paths', type: 'list', default: [] },
      { name: 'target_directory', type: 'string' },
      { name: 'duration', type: 'integer', min: 60, max: 86400, default: 3600 }
    ]
  })
  vm.selectedType = 'file_transfer'
  await vm.configure()
  const durationHelp = () => vm.fieldsMeta.param_duration.helpTextFormatter()
  assert.equal(vm.fieldsMeta.param_duration.helpText, '')
  assert.equal(durationHelp(), 'TicketTransferExecutionNextStep:TicketTransferExecuteUpload')
  const values = { ...vm.initial }
  const update = (patch) => Object.assign(values, patch)
  assert.equal(values.param_direction, 'upload')
  assert.equal(vm.fieldsMeta.param_files.hidden(), false)
  assert.equal(vm.fieldsMeta.param_files.helpText, '')
  assert.equal(vm.fieldsMeta.param_target_directory.helpText, '')
  assert.equal(vm.fieldsMeta.param_target_directory.helpTip, 'TicketTransferTargetHelp')
  assert.equal(
    vm.fieldsMeta.param_target_directory.el.placeholder,
    'TicketTransferDirectoryExample'
  )
  assert.equal(vm.fieldsMeta.param_paths.hidden(), true)
  const file = { id: 'file-a', name: 'report.txt', size: 12 }
  values.param_files = [file.id]
  values.param_target_directory = '/tmp/reports'
  values.param_paths = '/var/log/app.log'
  vm.fieldsMeta.param_files.on['files-change']([[file]])
  const uploadDraft = structuredClone({ ...values, attachments: toRaw(values.attachments) })
  vm.fieldsMeta.param_files.on.busy([true])
  assert.equal(vm.fieldsMeta.param_direction.el.disabled, true)
  assert.equal(vm.fieldsMeta.param_direction.helpTextFormatter(), 'TicketTransferWaitDirection')
  values.param_direction = 'download'
  vm.fieldsMeta.param_direction.on.change(['download'], update)
  assert.equal(values.param_direction, 'upload')
  assert.equal(vm.transferDirection, 'upload')
  assert.equal(vm.transferUploading, true)
  assert.throws(() => vm.cleanFormValue(values), /TicketTransferWaitUpload/)
  vm.fieldsMeta.param_files.on.busy([false])
  assert.equal(vm.fieldsMeta.param_direction.el.disabled, false)
  assert.equal(vm.fieldsMeta.param_direction.helpTextFormatter(), '')
  values.param_direction = 'download'
  vm.fieldsMeta.param_direction.on.change(['download'], update)
  assert.equal(durationHelp(), 'TicketTransferExecutionNextStep:TicketTransferFetchFiles')
  assert.equal(vm.fieldsMeta.param_files.hidden(), true)
  assert.equal(vm.fieldsMeta.param_paths.hidden(), false)
  assert.deepEqual(values, { ...uploadDraft, param_direction: 'download' })
  const download = vm.cleanFormValue(values).request_data
  assert.deepEqual(download.paths, ['/var/log/app.log'])
  assert.equal('files' in download, false)
  assert.equal('target_directory' in download, false)
  values.param_direction = 'upload'
  vm.fieldsMeta.param_direction.on.change(['upload'], update)
  assert.equal(vm.fieldsMeta.param_files.hidden(), false)
  assert.equal(vm.fieldsMeta.param_paths.hidden(), true)
  assert.deepEqual(values, uploadDraft)
  assert.deepEqual(vm.fieldsMeta.param_files.el.uploadedFiles, [file])
  const upload = vm.cleanFormValue(values).request_data
  assert.deepEqual(upload.files, ['file-a'])
  assert.equal(upload.target_directory, '/tmp/reports')
  assert.equal('paths' in upload, false)
  assert.deepEqual(values, uploadDraft, 'submitting must not erase the other direction draft')
  await vm.fieldsMeta.org_id.on.change(['org-2'], update)
  assert.equal(vm.fieldsMeta.param_files.el.orgId, 'org-2')
  assert.equal(vm.transferDirection, 'upload')
  assert.equal(durationHelp(), 'TicketTransferExecutionNextStep:TicketTransferExecuteUpload')
  assert.equal(vm.transferUploading, false)
  assert.deepEqual(values.param_files, [])
  assert.deepEqual(values.param_paths, [])
  assert.equal(values.param_target_directory, '')
  assert.deepEqual(vm.fieldsMeta.param_files.el.uploadedFiles, [])
  const validate = (field, value) => {
    let error
    vm.fieldsMeta[field].rules[0].validator(null, value, (result) => {
      error = result
    })
    return error
  }
  assert.ok(validate('param_files', []))
  assert.ok(validate('param_target_directory', ''))
  assert.equal(validate('param_paths', ''), undefined)
})

test('failed workflow loads keep generic forms usable and retry changes only the workflow', async () => {
  const vm = await createAccountForm(async () => {
    throw new Error('offline')
  })
  assert.equal(vm.formReady, true)
  assert.equal(vm.workflowReady, false)
  assert.equal(vm.fieldsMeta.workflow_id.el.failed, true)
  const draft = {
    ...vm.initial,
    title: 'Keep this title',
    param_asset: 'asset-a',
    param_accounts: ['root']
  }
  const original = structuredClone({ ...draft, attachments: toRaw(draft.attachments) })
  let resolve
  vm.$axios.get = () =>
    new Promise((done) => {
      resolve = done
    })
  const retry = vm.fieldsMeta.workflow_id.on.retry([], (patch) => Object.assign(draft, patch))
  assert.equal(vm.fieldsMeta.workflow_id.el.loading, true)
  assert.equal(vm.workflowReady, false)
  resolve([
    { id: 'flow-a', name: 'A' },
    { id: 'flow-b', name: 'B' }
  ])
  await retry
  assert.equal(vm.workflowReady, true)
  assert.equal(vm.fieldsMeta.workflow_id.el.disabled, false)
  assert.deepEqual(draft, { ...original, workflow_id: 'flow-a' })

  const pending = []
  vm.$axios.get = () => new Promise((resolve, reject) => pending.push({ resolve, reject }))
  const old = vm.loadFlows('old-org')
  const current = vm.loadFlows('current-org')
  pending[0].reject(new Error('offline'))
  assert.equal(await old, undefined)
  assert.equal(vm.fieldsMeta.workflow_id.el.loading, true)
  assert.equal(vm.fieldsMeta.workflow_id.el.failed, false)
  pending[1].resolve([])
  assert.equal(await current, null)
  assert.equal(vm.workflowReady, false)
  assert.equal(vm.fieldsMeta.workflow_id.el.loading, false)
})

test('reapply hydrates resource labels, original workflow and file paths without uploading old files', async () => {
  const vm = await createAccountForm(async () => [])
  vm.$route = { query: { source_ticket: 'old', oid: 'org-1' } }
  const source = {
    type: 'change_secret',
    org_id: 'org-1',
    title: 'Reuse this',
    comment: 'Purpose',
    workflow_id: 'flow-old',
    source_ticket: { id: 'old' },
    warnings: [],
    request_data: {
      asset: 'asset-1',
      accounts: ['root'],
      paths: ['/tmp/a,b', 'C:\\reports\\a.txt']
    },
    resources: { asset: [{ id: 'asset-1', name: 'Server', address: '127.0.0.1' }] }
  }
  vm.$axios.get = async (url) =>
    url.includes('/actions/')
      ? source
      : url.includes('/workflows/')
        ? [
            { id: 'first', name: 'First' },
            { id: 'flow-old', name: 'Original' }
          ]
        : ['root']
  await vm.configure()
  assert.equal(vm.formReady, true)
  assert.equal(vm.initial.title, 'Reuse this')
  assert.equal(vm.initial.workflow_id, 'flow-old')
  assert.equal(vm.initial.param_paths, '/tmp/a,b\nC:\\reports\\a.txt')
  assert.deepEqual(vm.initial.param_accounts, ['root'])
  assert.deepEqual(vm.fieldsMeta.param_asset.el.options, [
    { value: 'asset-1', label: 'Server (127.0.0.1)' }
  ])
  assert.equal(vm.cleanFormValue(vm.initial).source_ticket_id, 'old')
  assert.equal(vm.initial.param_secret_type, 'password')
  source.request_data.secret_type = 'ssh_key'
  await vm.configure()
  assert.equal(vm.cleanFormValue(vm.initial).request_data.secret_type, 'ssh_key')
  assert.deepEqual(vm.initial.param_accounts, ['root'])
  source.request_data.secret_type = 'unknown'
  await vm.configure()
  assert.equal(vm.formReady, false)
  assert.equal(vm.loadError, true)
  source.type = 'file_transfer'
  vm.plugins.push({
    type: 'file_transfer',
    fields: [
      { name: 'direction', type: 'choice', choices: [{ value: 'upload' }, { value: 'download' }] },
      { name: 'paths', type: 'list' },
      { name: 'files', type: 'list' },
      { name: 'target_directory', type: 'string' }
    ]
  })
  vm.selectedType = 'file_transfer'
  Object.assign(source.request_data, { direction: 'download', files: ['old-file'] })
  await vm.configure()
  assert.equal(vm.transferDirection, 'download')
  assert.equal(vm.fieldsMeta.param_paths.hidden(), false)
  assert.equal(vm.fieldsMeta.param_files.hidden(), true)
  assert.deepEqual(vm.initial.param_files, [])
  source.request_data.direction = 'upload'
  await vm.configure()
  assert.equal(vm.fieldsMeta.param_files.hidden(), false)
  assert.deepEqual(vm.initial.param_files, [])
})

test('failed or mismatched reapply cannot silently open a blank submittable form', async () => {
  const vm = await createAccountForm(async () => [])
  vm.$route = { query: { source_ticket: 'old' } }
  vm.$axios.get = async () => {
    throw new Error('Denied')
  }
  await vm.configure()
  assert.equal(vm.loadError, true)
  assert.equal(vm.formReady, false)
  vm.$axios.get = async () => ({ type: 'file_transfer' })
  await vm.configure()
  assert.equal(vm.loadError, true)
  assert.equal(vm.formReady, false)
})

test('resource-adjustable forms mark resources only when the existing validator requires them', async () => {
  const vm = await createAccountForm(async () => [])
  vm.plugins[0].resource_adjustment = true
  await vm.configure()
  for (const descriptionAllowed of [false, true, false]) {
    vm.resourceAvailability = { description_allowed: descriptionAllowed }
    for (const name of ['param_asset', 'param_accounts']) {
      const field = vm.fieldsMeta[name]
      assert.equal(field.required(), !descriptionAllowed)
      let error
      field.rules[0].validator({}, [], (result) => {
        error = result
      })
      assert.equal(Boolean(error), !descriptionAllowed)
      field.rules[0].validator({}, ['selected'], (result) => {
        error = result
      })
      assert.equal(error, undefined)
    }
  }
})

test('saving a file transfer excludes uploaded files and attachments after confirmation only', async () => {
  const vm = await createAccountForm(async () => [])
  vm.plugins.push({
    type: 'file_transfer',
    fields: [
      { name: 'direction', type: 'choice', choices: [{ value: 'upload' }, { value: 'download' }] },
      { name: 'files', type: 'list' },
      { name: 'target_directory', type: 'string' },
      { name: 'attachments', type: 'list' }
    ]
  })
  vm.selectedType = 'file_transfer'
  await vm.configure()
  const calls = []
  const values = {
    ...vm.initial,
    param_files: ['temp-id'],
    param_attachments: ['attachment-id'],
    attachments: [new File(['proof'], 'proof.pdf')],
    param_target_directory: '/opt'
  }
  vm.$confirm = async () => {
    throw new Error('cancel')
  }
  vm.$axios.post = async (url, payload) => calls.push({ url, payload })
  vm.$router = { push: (route) => calls.push({ route }) }
  vm.$message = { success() {} }
  await vm.saveTicketForm('draft', values)
  assert.equal(calls.length, 0)
  assert.equal(vm.savingKind, '')
  vm.$confirm = async () => 'confirm'
  await vm.saveTicketForm('draft', values)
  assert.deepEqual(calls[0].payload.request_data, { direction: 'upload', target_directory: '/opt' })
  assert.equal('attachments' in calls[0].payload, false)
  assert.equal(values.attachments[0].name, 'proof.pdf')
  assert.deepEqual(values.param_files, ['temp-id'])
  assert.deepEqual(values.param_attachments, ['attachment-id'])
})

async function savedFormWithFailedOptions(kind) {
  const vm = await createAccountForm(async () => [])
  vm.$route = { query: { form_id: 'saved', edit_template: kind === 'template' ? '1' : '0' } }
  vm.$axios.get = async (url) => {
    if (!url.includes('/ticket-forms/')) throw new Error('offline')
    return {
      id: 'saved',
      kind,
      name: 'Production',
      type: 'change_secret',
      org_id: 'org-1',
      workflow_id: 'flow',
      request_data: { asset: 'server', secret_type: 'ssh_key', accounts: ['admin', 'ops'] },
      warnings: []
    }
  }
  await vm.configure()
  return vm
}

test('changing credential type clears same-name accounts and discards a pending retry', async () => {
  const vm = await savedFormWithFailedOptions('draft')
  const form = { ...vm.initial }
  const update = (patch) => Object.assign(form, patch)
  const requests = []
  vm.$axios.get = (url, { params }) => new Promise((resolve) => requests.push({ params, resolve }))
  const accounts = vm.fieldsMeta.param_accounts
  assert.equal(accounts.el.validateEvent, false)
  assert.equal(accounts.required, true)
  const pending = accounts.on['visible-change']([true], update)
  assert.equal(requests[0].params.secret_type, 'ssh_key')
  const type = vm.fieldsMeta.param_secret_type
  assert.equal(type.type, 'radio-group')
  form.param_secret_type = 'password'
  const change = type.on.change([form.param_secret_type], update)
  assert.deepEqual(form.param_accounts, [])
  assert.equal(requests[1].params.asset, 'server')
  assert.equal(requests[1].params.secret_type, 'password')
  requests[1].resolve(['admin'])
  await change
  requests[0].resolve(['ops'])
  await pending
  assert.deepEqual(accounts.el.options, [{ value: 'admin', label: 'admin' }])
  assert.deepEqual(form.param_accounts, [])
})

test('saving only a comment preserves draft and template selections while options are offline', async () => {
  for (const kind of ['draft', 'template']) {
    const vm = await savedFormWithFailedOptions(kind)
    const values = { ...vm.initial, comment: 'Revised' }
    assert.equal(vm.invalidWorkflow, false)
    assert.equal(vm.prefillWarnings, false)
    assert.equal(vm.pendingAccounts, true)
    let saved
    vm.$axios.put = async (url, payload) => {
      saved = payload
    }
    vm.$router = { push() {} }
    vm.$message = { success() {} }
    await vm.ticketFormButtons[0].callback(values, { validateField: async () => true })
    assert.equal(saved.comment, 'Revised')
    assert.equal(saved.workflow_id, 'flow')
    assert.equal(saved.request_data.secret_type, 'ssh_key')
    assert.deepEqual(saved.request_data.accounts, ['admin', 'ops'])
  }
})

test('only successful retries remove unavailable selections from a saved form', async () => {
  for (const accounts of [['admin', 'ops'], ['ops'], []]) {
    const vm = await savedFormWithFailedOptions('draft')
    const values = { ...vm.initial }
    const update = (patch) => Object.assign(values, patch)
    const retry = vm.fieldsMeta.param_accounts.on['visible-change']
    await retry([true], update)
    assert.deepEqual(values.param_accounts, ['admin', 'ops'])
    assert.equal(vm.prefillWarnings, false)
    vm.$axios.get = async (url) => (url.includes('/workflows/') ? [] : accounts)
    await retry([true], update)
    assert.deepEqual(values.param_accounts, accounts)
    assert.equal(vm.prefillWarnings, accounts.length < 2)
    assert.equal(vm.accountStates.accounts.failed, false)
    assert.equal(vm.pendingAccounts, false)
    await vm.fieldsMeta.workflow_id.on.retry([], update)
    assert.equal(values.workflow_id, '')
    assert.equal(vm.invalidWorkflow, true)
    vm.$axios.get = async () => {
      throw new Error('offline')
    }
    await vm.fieldsMeta.workflow_id.on.retry([], update)
    assert.equal(values.workflow_id, '')
  }
})

test('retry respects manual account removals and asset changes', async () => {
  const vm = await savedFormWithFailedOptions('draft')
  const values = { ...vm.initial, param_accounts: ['ops'] }
  const update = (patch) => Object.assign(values, patch)
  const handlers = vm.fieldsMeta.param_accounts.on
  handlers.change([values.param_accounts], update)
  vm.$axios.get = async () => ['admin']
  await handlers['visible-change']([true], update)
  assert.deepEqual(values.param_accounts, [])

  vm.$axios.get = async () => {
    throw new Error('offline')
  }
  await vm.fieldsMeta.param_asset.on.change(['new-server'], update)
  vm.$axios.get = async () => ['admin', 'ops']
  await handlers['visible-change']([true], update)
  assert.deepEqual(values.param_accounts, [])
})

test('templates open as editable new requests and only explicit template editing updates the original', async () => {
  const vm = await createAccountForm(async () => [])
  const template = {
    id: 'template-id',
    kind: 'template',
    name: 'Stored name',
    date_updated: '2026-12-18T10:00:00.321456Z',
    type: 'change_secret',
    title: 'Request title',
    org_id: 'org-1',
    workflow_id: null,
    request_data: { asset: 'server', accounts: ['admin'] },
    warnings: ['workflow']
  }
  const calls = []
  vm.$route = { query: { form_id: template.id, oid: template.org_id } }
  vm.$axios.get = async (url) =>
    url.includes('/ticket-forms/')
      ? template
      : url.includes('/workflows/')
        ? [{ id: 'different', name: 'Different' }]
        : ['admin']
  vm.$axios.post = async (url, payload) => calls.push({ url, payload })
  vm.$axios.put = async (url, payload) => calls.push({ url, payload })
  vm.$router = { push: (route) => calls.push({ route }) }
  vm.$message = { success() {} }
  await vm.configure()
  assert.equal(vm.fieldsMeta.org_id.el.disabled, false)
  assert.equal(vm.initial.workflow_id, '')
  assert.equal(vm.fieldsMeta.workflow_id.el.disabled, false)
  assert.equal(vm.invalidWorkflow, true)
  assert.equal(vm.prefillWarnings, false)
  assert.deepEqual(vm.initial.param_accounts, ['admin'])
  await vm.saveTicketForm('template', vm.initial)
  assert.equal(calls.length, 0)
  assert.equal(vm.newTemplateName, 'Request title')
  await assert.rejects(vm.submitTicket({}), /Ticket submission unavailable/)
  assert.equal(vm.fields[0][1].includes('template_name'), false)
  await vm.saveNewTemplate('new name', () => vm.initial)
  assert.equal(vm.newTemplateName, null)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, '/api/v1/tickets/ticket-forms/')
  assert.equal(calls[0].payload.name, 'new name')
  assert.equal(vm.submitted, false)
  await vm.performSubmit(vm.cleanFormValue({ ...vm.initial, workflow_id: 'different' }))
  assert.equal(calls[1].url, '/api/v1/tickets/tickets/open/')
  assert.equal('draft_id' in calls[1].payload, false)
  vm.$route.query.edit_template = '1'
  await vm.configure()
  assert.equal(vm.fieldsMeta.org_id.el.disabled, true)
  assert.equal(vm.fieldsMeta.attachments.hidden(), true)
  assert.deepEqual(
    vm.ticketFormButtons.map((button) => button.title),
    ['TicketSaveTemplate', 'Cancel']
  )
  await assert.rejects(vm.performSubmit(vm.cleanFormValue(vm.initial)))
  assert.equal(vm.fields[0][1][0], 'template_name')
  assert.equal(vm.initial.template_name, 'Stored name')
  assert.equal(vm.initial.title, 'Request title')
  const checked = []
  const form = {
    validateField: async (prop) => {
      checked.push(prop)
      return false
    },
    scrollToField: (prop) => checked.push(prop)
  }
  await vm.ticketFormButtons[0].callback({ ...vm.initial, template_name: '   ' }, form)
  assert.deepEqual(checked, ['template_name', 'template_name'])
  assert.equal(calls.length, 2)
  form.validateField = async (prop) => prop === 'template_name'
  await vm.ticketFormButtons[0].callback({ ...vm.initial, template_name: ' new name ' }, form)
  assert.equal(vm.newTemplateName, null)
  assert.equal(calls[2].payload.title, 'Request title')
  assert.equal('template_name' in calls[2].payload.request_data, false)
  assert.equal(calls[2].url, '/api/v1/tickets/ticket-forms/template-id/')
  assert.equal(calls[2].payload.date_updated, template.date_updated)
  assert.equal(calls[2].payload.name, 'new name')
  assert.deepEqual(calls[3].route, { name: 'MyTicketList' })
})

test('a saved draft can be updated without a workflow and saved separately as an independent template', async () => {
  const vm = await createAccountForm(async () => [])
  const draft = {
    id: 'draft-id',
    kind: 'draft',
    type: 'change_secret',
    title: 'Request title',
    org_id: 'org-1',
    date_updated: '2026-12-18T10:00:00.321456Z',
    request_data: {},
    source_ticket: { id: 'old-ticket' },
    warnings: ['asset', 'accounts']
  }
  const calls = []
  vm.$route = { query: { form_id: draft.id } }
  vm.$axios.get = async (url) => (url.includes('/ticket-forms/') ? draft : [])
  vm.$axios.post = async (url, payload) => calls.push({ url, payload })
  vm.$axios.put = async (url, payload) => calls.push({ url, payload })
  vm.$router = { push: (route) => calls.push({ route }) }
  const messages = []
  vm.$message = { success: (message) => messages.push(message) }
  vm.$t = (key, params) => (key === 'TicketDraftSaved' ? params.menu : key)
  vm.plugins[0].resource_adjustment = true
  await vm.configure()
  assert.equal(vm.fieldsMeta.org_id.el.disabled, true)
  assert.equal(vm.workflowReady, false)
  assert.equal(vm.prefillWarnings, true)
  assert.equal(vm.invalidWorkflow, false)
  vm.availabilityFailed = true
  assert.throws(() => vm.cleanFormValue(vm.initial), /TicketResourceLoadFailed/)
  await vm.saveTicketForm('template', vm.initial)
  assert.equal(calls.length, 0)
  await vm.saveNewTemplate('Independent', () => vm.initial)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, '/api/v1/tickets/ticket-forms/')
  assert.equal('source_ticket_id' in calls[0].payload, false)
  assert.equal('date_updated' in calls[0].payload, false)
  await vm.saveTicketForm('draft', vm.initial)
  assert.equal(calls[1].url, '/api/v1/tickets/ticket-forms/draft-id/')
  assert.equal(calls[1].payload.date_updated, draft.date_updated)
  assert.equal(calls[1].payload.source_ticket_id, 'old-ticket')
  assert.deepEqual(calls[2].route, { name: 'MyTicketList' })
  assert.deepEqual(messages, ['TicketTemplateSaved', 'RequestTickets → TicketDrafts'])
  vm.$route.query.edit_template = '1'
  await vm.configure()
  assert.equal(vm.formReady, false)
  assert.equal(vm.loadError, true)
})

test('inline template naming saves current values, omits uploads and prevents duplicate requests', async () => {
  const vm = await createAccountForm(async () => [])
  await vm.configure()
  const calls = []
  vm.$message = { success() {} }
  vm.$axios.post = async (url, payload) => calls.push({ url, payload })
  const values = { ...vm.initial, title: '', param_files: ['tmp'] }
  const getValues = () => values
  await vm.ticketFormButtons[1].callback(values)
  assert.equal(vm.newTemplateName, '')
  assert.equal(vm.hasTicketFiles(values), true)
  await vm.saveNewTemplate('  ', getValues)
  await vm.saveNewTemplate('x'.repeat(257), getValues)
  assert.equal(calls.length, 0)
  vm.newTemplateName = null
  await vm.saveNewTemplate('cancelled', getValues)
  assert.equal(calls.length, 0)
  values.title = 'Daily'
  await vm.ticketFormButtons[1].callback(values)
  assert.equal(vm.newTemplateName, 'Daily')
  Object.assign(values, { title: 'Revised', comment: 'current', workflow_id: 'flow-2' })
  await Promise.all([
    vm.saveNewTemplate(' My template ', getValues),
    vm.saveNewTemplate('Duplicate', getValues)
  ])
  assert.equal(calls.length, 1)
  assert.equal(calls[0].payload.name, 'My template')
  assert.equal(calls[0].payload.title, 'Revised')
  assert.equal(calls[0].payload.comment, 'current')
  assert.equal(calls[0].payload.workflow_id, 'flow-2')
  assert.equal('files' in calls[0].payload.request_data, false)
  assert.equal('template_name' in calls[0].payload.request_data, false)
  assert.deepEqual(values.param_files, ['tmp'])
  assert.equal(vm.newTemplateName, null)
  assert.equal(vm.submitted, false)
})

test('plugin templates omit attachments while final submission sends them with the draft version', async () => {
  const vm = await createAccountForm(async () => [])
  await vm.configure()
  const calls = []
  vm.$message = { success() {} }
  vm.$axios.post = async (_, payload) => calls.push(payload)
  vm.savedForm = { id: 'draft', kind: 'draft', date_updated: '2026-12-18T10:00:00.123456Z' }
  const values = { ...vm.initial, title: 'Daily', attachments: [new File(['proof'], 'proof.pdf')] }
  await vm.saveTicketForm('template', values)
  await vm.saveNewTemplate('Daily', () => values)
  assert.equal('attachments' in calls[0], false)
  await vm.performSubmit(vm.cleanFormValue(values))
  assert.equal(calls[1].get('draft_id'), vm.savedForm.id)
  assert.equal(calls[1].get('draft_updated_at'), vm.savedForm.date_updated)
  assert.equal(calls[1].get('attachments').name, 'proof.pdf')
})

test('failed template creation leaves the inline editor available for retry', async () => {
  const vm = await createAccountForm(async () => [])
  await vm.configure()
  vm.$axios.post = async () => {
    throw { response: { status: 400 } }
  }
  vm.$message = { success() {} }
  const values = { ...vm.initial, title: 'Initial' }
  await vm.saveTicketForm('template', values)
  await vm.saveNewTemplate('Edited', () => values)
  assert.equal(vm.newTemplateName, 'Initial')
  assert.equal(vm.savingKind, '')
  vm.$axios.post = async () => ({})
  await vm.saveNewTemplate('Edited', () => values)
  assert.equal(vm.newTemplateName, null)
  assert.equal(vm.submitted, false)
})

test('template naming ignores IME confirmation and handles Enter and Escape locally', async () => {
  const { readFile } = await import('node:fs/promises')
  const { parse } = await import('@vue/compiler-sfc')
  const source = await readFile(
    new URL('../src/views/tickets/components/TicketTemplateBar.vue', import.meta.url),
    'utf8'
  )
  const script = parse(source).descriptor.script.content
  const bar = compileFunction(script.replace('export default', 'return'))()
  const emitted = []
  const vm = {
    ...bar.methods,
    ...bar.data.call({ initialName: '  Daily checks  ' }),
    get canSave() {
      return bar.computed.canSave.call(this)
    },
    $emit: (...args) => emitted.push(args)
  }
  const composing = { isComposing: true }
  vm.onEnter(composing)
  vm.cancel(composing)
  assert.deepEqual(emitted, [])
  let prevented = false
  const enter = {
    preventDefault: () => {
      prevented = true
    }
  }
  vm.onEnter(enter)
  assert.equal(prevented, true)
  vm.saving = true
  vm.onEnter(enter)
  vm.cancel({})
  vm.saving = false
  vm.cancel({})
  assert.deepEqual(emitted, [['save', 'Daily checks'], ['cancel']])
})
