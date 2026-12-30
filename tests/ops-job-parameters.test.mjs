import assert from 'node:assert/strict'
import test from 'node:test'
import {
  SECRET_MASK,
  copyTemplateVariable,
  displayDefault,
  formatParameterValue,
  fromEditorForm,
  groupFields,
  jobInputRows,
  parameterErrors,
  parameterRows,
  parseOptions,
  validChoiceDefault,
  runFieldMeta,
  toEditorForm
} from '../src/utils/jms/jobParameters.js'
import { rerunState } from '../src/utils/jms/executionHosts.js'

test('options are label:value lines', () => {
  assert.deepEqual(parseOptions('Prod: prod\n\nTest:test\nplain'), [
    { label: 'Prod', value: 'prod' },
    { label: 'Test', value: 'test' },
    { label: 'plain', value: 'plain' }
  ])
})

test('old text and select variables open in the editor with their defaults', () => {
  const text = toEditorForm({
    name: 'Host',
    var_name: 'host',
    type: 'text',
    text_default_value: 'a'
  })
  assert.equal(text.type, 'text')
  assert.equal(text.default_text, 'a')
  const select = toEditorForm({
    type: { value: 'select', label: 'Select' },
    extra_args: 'A:a\nB:b',
    default_value: 'b'
  })
  assert.equal(select.type, 'select')
  assert.equal(select.default_select, 'b')
  assert.equal(select.default_multi_select, '')
})

test('the editor sends typed defaults and the rules of the type only', () => {
  const number = fromEditorForm({
    ...toEditorForm({ type: 'number' }),
    name: 'Count',
    var_name: 'jms_count',
    default_number: 3,
    rule_min: 1,
    rule_max: '',
    rule_integer: true,
    rule_pattern: 'ignored'
  })
  assert.equal(number.var_name, 'count')
  assert.equal(number.default_value, 3)
  assert.deepEqual(number.rules, { min: 1, integer: true })
  assert.equal(number.extra_args, '')

  const text = fromEditorForm({
    ...toEditorForm({ type: 'text' }),
    default_text: 'web',
    rule_max_length: 8,
    rule_pattern: '^[a-z]+$',
    rule_pattern_message: 'Lowercase',
    rule_min: 4
  })
  assert.deepEqual(text.rules, { max_length: 8, pattern: '^[a-z]+$', pattern_message: 'Lowercase' })

  const multi = fromEditorForm({
    ...toEditorForm({ type: 'multi_select', extra_args: 'A:a\nB:b' }),
    default_multi_select: ['b']
  })
  assert.deepEqual(multi.default_value, ['b'])
  assert.equal(multi.extra_args, 'A:a\nB:b')

  assert.equal(
    fromEditorForm({ ...toEditorForm({ type: 'bool' }), default_bool: true }).default_value,
    true
  )
})

test('secret defaults are only sent when typed or cleared', () => {
  const saved = { id: 'v1', type: 'secret', has_secret_default: true }
  const kept = fromEditorForm(toEditorForm(saved), saved)
  assert.equal(kept.id, 'v1')
  assert.equal('secret_default' in kept, false)
  assert.equal(kept.has_secret_default, true)
  assert.equal(kept.default_value, null)

  const changed = fromEditorForm({ ...toEditorForm(saved), secret_default: 's3cret-value' }, saved)
  assert.equal(changed.secret_default, 's3cret-value')

  const cleared = fromEditorForm({ ...toEditorForm(saved), clear_secret_default: true }, saved)
  assert.equal(cleared.clear_secret_default, true)
  assert.equal(cleared.has_secret_default, false)
})

test('template variables are copied without ids or secret values', () => {
  const copy = copyTemplateVariable({
    id: 'v1',
    playbook: 'p1',
    name: 'Token',
    var_name: 'token',
    type: { value: 'secret', label: 'Secret' },
    has_secret_default: true,
    secret_default: 'x',
    group: 'Auth',
    rules: { max_length: 64 }
  })
  assert.deepEqual(copy, {
    name: 'Token',
    var_name: 'token',
    type: 'secret',
    group: 'Auth',
    rules: { max_length: 64 }
  })
})

test('the run form groups parameters and picks a control per type', () => {
  const formData = [
    { var_name: 'a', type: 'text' },
    {
      var_name: 'b',
      type: 'number',
      group: 'Deploy',
      extra_args: { min: 1, max: 9, integer: true }
    },
    { var_name: 'c', type: 'bool', group: 'Deploy' },
    { var_name: 'd', type: 'secret', has_default: true }
  ]
  assert.deepEqual(groupFields(formData), [
    ['', ['a', 'd']],
    ['Deploy', ['b', 'c']]
  ])
  const number = runFieldMeta(formData[1])
  assert.equal(number.type, 'input-number')
  assert.equal(number.el.min, 1)
  assert.equal(number.el.precision, 0)
  assert.equal(runFieldMeta(formData[2]).type, 'switch')
  const secret = runFieldMeta(formData[3], (key) => `t:${key}`)
  assert.equal(secret.el.type, 'password')
  assert.equal(secret.el.placeholder, 't:OpsJobParameters.SecretKeepDefault')
  const many = runFieldMeta({
    var_name: 'e',
    type: 'multi_select',
    extra_args: { options: 'a\nb\nc\nd\ne' }
  })
  assert.equal(many.type, 'select')
  assert.equal(many.el.multiple, true)
})

test('server errors for run parameters map to the run form fields', () => {
  const error = { response: { data: { parameters: { count: ['Too big'], jms_envs: 'Choose' } } } }
  assert.deepEqual(parameterErrors(error), { count: 'Too big', envs: 'Choose' })
  assert.deepEqual(parameterErrors({ response: { data: { job: ['x'] } } }), {})
})

test('values are displayed by type and secrets stay masked', () => {
  const labels = { yes: 'Yes', no: 'No' }
  assert.equal(formatParameterValue(true, labels), 'Yes')
  assert.equal(formatParameterValue(['a', 'b']), 'a, b')
  assert.equal(formatParameterValue(''), '-')
  assert.equal(displayDefault({ type: 'secret', has_secret_default: true }), SECRET_MASK)
  assert.equal(displayDefault({ type: 'secret', default_value: 'leak' }), '-')
  assert.equal(displayDefault({ type: 'number', default_value: 0 }), '0')
  assert.deepEqual(parameterRows({ jms_token: SECRET_MASK, jms_n: 2 }), [
    { key: 'jms_token', name: 'token', label: 'token', value: SECRET_MASK, secret: true },
    { key: 'jms_n', name: 'n', label: 'n', value: 2, secret: false }
  ])
})

test('rerun state lists the secrets a retry asks for', () => {
  const secrets = [{ var_name: 'token', name: 'Token', required: true }]
  assert.deepEqual(rerunState({ rerun: { all: true, secrets } }).secrets, secrets)
  assert.deepEqual(rerunState({}).secrets, [])
})

test('required inputs can omit defaults and credentials carry only a kind', () => {
  const env = toEditorForm({
    var_name: 'HTTP_PROXY',
    required: true,
    rules: { usage: 'environment' }
  })
  assert.deepEqual(fromEditorForm(env).rules, { usage: 'environment' })
  assert.equal(fromEditorForm(env).default_value, '')
  const credential = fromEditorForm({
    ...env,
    usage: 'credential',
    credential_kind: 'http_token',
    default_text: 'ignore'
  })
  assert.equal(credential.default_value, null)
  assert.deepEqual(credential.rules, { usage: 'credential', credential_kind: 'http_token' })
})

test('job inputs show effective providers, explicit bindings, and missing schedule inputs', () => {
  const definitions = [
    { var_name: 'jms_zone', required: true },
    { var_name: 'count', type: 'number', default_value: 0 },
    { var_name: 'debug', type: 'bool' },
    { var_name: 'region', required: true },
    { var_name: 'git', extra_args: { usage: 'credential', credential_kind: 'git' }, required: true }
  ]
  const mapping = {
    debug: { source: 'value', value: false },
    region: { source: 'variable', name: 'other' }
  }
  const rows = jobInputRows(definitions, [], mapping, { zone: 'Inventory', other: 'Set' }, true)
  assert.deepEqual(
    rows.map((r) => r.effective),
    ['variable', 'default', 'value', 'variable', 'credential']
  )
  assert.deepEqual(
    rows.filter((r) => r.missing).map((r) => r.name),
    ['git']
  )
  assert.equal(rows[3].provider, 'Set')
  const changed = jobInputRows(
    definitions,
    [{ var_name: 'zone', required: true }],
    mapping,
    {},
    true
  )
  assert.deepEqual(
    changed.filter((r) => r.missing).map((r) => r.name),
    ['zone', 'region', 'git']
  )
  assert.equal(jobInputRows(definitions, [], {}, {}, false)[0].missing, false)
})

test('job values and labels never replace the type, required flag or rules from code', () => {
  const source = [
    { var_name: 'jms_port', type: 'number', required: true, extra_args: { min: 1 }, default_value: 80 },
    { var_name: 'token', type: 'secret', required: true, rules: { min_length: 8 } }
  ]
  const own = [
    { var_name: 'port', name: 'Local port', type: 'text', required: false, rules: {}, default_value: 8080 },
    { var_name: 'token', type: 'text', required: false, default_value: 'unusable' },
    { var_name: 'verbose', type: 'bool', default_value: false }
  ]
  const [port, token, verbose] = jobInputRows(source, own, {}, {}, true)
  assert.equal(port.overridden, true)
  assert.equal(port.item.name, 'Local port')
  assert.equal(port.item.default_value, 8080)
  assert.equal(port.type, 'number')
  assert.equal(port.item.required, true)
  assert.deepEqual(port.rules, { min: 1 })
  assert.equal(token.type, 'secret')
  assert.equal(token.missing, true)
  assert.deepEqual(token.rules, { min_length: 8 })
  assert.equal(verbose.overridden, false)
  assert.equal(verbose.effective, 'default')
  assert.equal(source[0].default_value, 80)
})

test('choice defaults accept typed option values and preserve multi-select values containing commas', () => {
  const options = 'Production:prod\nEast:east,us\nTest:test'
  assert.ok(validChoiceDefault('select',' prod ',options))
  assert.ok(validChoiceDefault('select','',options))
  assert.ok(!validChoiceDefault('select','Production',options))
  assert.ok(!validChoiceDefault('multi_select','prod\nmissing',options))
  const previous = {type:'multi_select',extra_args:options,default_value:['prod','east,us']}
  const form = toEditorForm(previous)
  assert.equal(form.default_multi_select,'prod\neast,us')
  assert.deepEqual(fromEditorForm(form).default_value,previous.default_value)
  form.default_multi_select = ' test \n\nprod\ntest'
  assert.deepEqual(fromEditorForm(form).default_value,['test','prod'])
})

async function parameterEditor(live) {
  const { readFile } = await import('node:fs/promises')
  const { parse } = await import('@vue/compiler-sfc')
  const params = await import('../src/utils/jms/jobParameters.js')
  const source = await readFile(new URL('../src/components/Apps/VariableCreateUpdateForm/index.vue', import.meta.url), 'utf8')
  const script = parse(source).descriptor.script.content
    .replace(/^import[\s\S]*?from ['"][^'"]+['"]\s*$/gm, '')
    .replace('export default', 'return')
  const { structuredKinds } = await import('../src/utils/jms/credentials.js')
  const deps = { ...params, AutoDataForm: {}, structuredKinds }
  const component = new Function(...Object.keys(deps), script)(...Object.values(deps))
  const vm = {
    $t: key => key,
    variable: {},
    $refs: { AutoDataForm: { dataForm: { getFormValue: () => live } } }
  }
  return component.data.call(vm).fieldsMeta
}

test('parameter purposes keep their API values and only credentials require a credential type', async () => {
  const fields = await parameterEditor({})
  assert.deepEqual(fields.usage.options, [
    { value: 'parameter', label: 'OpsJobParameters.General' },
    { value: 'environment', label: 'OpsJobParameters.TargetEnv' },
    { value: 'credential', label: 'OpsCredential.Title' }
  ])
  for (const { value: usage } of fields.usage.options) {
    assert.equal(fields.type.hidden({ usage }), usage !== 'parameter')
    assert.equal(fields.credential_kind.hidden({ usage }), usage !== 'credential')
  }
  assert.ok(fields.credential_kind.options.some(option => option.value === 'ssh_key'))
})

test('the definition form validates the current option text and keeps the run picker separate', async () => {
  const live = { type: 'select', extra_args: 'Production:prod' }
  const fieldsMeta = await parameterEditor(live)
  assert.equal(fieldsMeta.default_select.type, 'input')
  assert.equal(fieldsMeta.default_multi_select.el.type, 'textarea')
  const check = value => {
    let error
    fieldsMeta.default_select.rules[0].validator({}, value, problem => { error = problem })
    return error?.message
  }
  assert.equal(check('prod'), undefined)
  live.extra_args = 'Staging:stage'
  assert.equal(check('prod'), 'OpsJobParameters.InvalidDefault')
  assert.equal(check('stage'), undefined)
  // Single-choice run fields are generated from the server's labeled_choice metadata.
  // The editor's input override must not replace the generated radio buttons or select.
  const run = runFieldMeta({ type: 'select', extra_args: { options: live.extra_args } })
  assert.equal(Object.hasOwn(run, 'type'), false)
})
