import assert from 'node:assert/strict'
import test from 'node:test'
import {
  SECRET_MASK,
  copyTemplateVariable,
  displayDefault,
  formatParameterValue,
  fromEditorForm,
  groupFields,
  parameterErrors,
  parameterRows,
  parseOptions,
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
  assert.deepEqual(select.default_multi_select, [])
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
