import assert from 'node:assert/strict'
import test from 'node:test'
import {
  bindingIds,
  credentialFieldNames,
  credentialFields,
  credentialInputErrors,
  credentialInputsPayload,
  envNameError,
  errorsByRow,
  fieldState,
  findKind,
  hiddenInPlaybooks,
  injectorNameError,
  injectorRowErrors,
  injectorRows,
  injectorSummary,
  moveItem,
  providedBy,
  providedByVariableSets,
  serializeInjectors,
  serializeVariables,
  variableRowErrors,
  varNameError
} from '../src/utils/jms/credentials.js'
import { diffFieldRows, formatFieldValue } from '../src/utils/jms/resourceRevisions.js'

// As `GET credentials/kinds/` returns them.
const KINDS = [
  {
    value: 'git',
    label: 'Git',
    fields: [
      {
        name: 'username',
        label: 'Username',
        secret: false,
        required: false,
        multiline: false,
        default: ''
      },
      {
        name: 'password',
        label: 'Password',
        secret: true,
        required: false,
        multiline: false,
        default: ''
      },
      {
        name: 'ssh_key',
        label: 'SSH private key',
        secret: true,
        required: false,
        multiline: true,
        default: ''
      }
    ],
    injectors: { env: { GIT_USERNAME: 'username' }, file_env: { GIT_SSH_KEY_FILE: 'ssh_key' } },
    user_fields: false,
    user_injectors: true
  },
  {
    value: 'http_token',
    label: 'HTTP token',
    fields: [
      {
        name: 'token',
        label: 'Token',
        secret: true,
        required: true,
        multiline: false,
        default: ''
      },
      {
        name: 'header',
        label: 'Header',
        secret: false,
        required: false,
        multiline: false,
        default: 'Authorization'
      }
    ],
    injectors: { extra_vars: { http_auth: 'token', http_auth_header: 'header' } },
    user_fields: false,
    user_injectors: true
  },
  {
    value: 'generic',
    label: 'Generic',
    fields: [],
    injectors: {},
    user_fields: true,
    user_injectors: true
  }
]

test('environment variable names follow the server deny list', () => {
  assert.equal(envNameError('API_TOKEN'), '')
  assert.equal(envNameError('_private'), '')
  assert.equal(envNameError('1ABC'), 'format')
  assert.equal(envNameError('A-B'), 'format')
  assert.equal(envNameError(''), 'format')
  for (const name of ['PATH', 'home', 'HTTPS_PROXY', 'my_proxy', 'TZ', 'GIT_SSH_COMMAND']) {
    assert.equal(envNameError(name), 'denied', name)
  }
  for (const name of [
    'LD_PRELOAD',
    'pythonpath',
    'ANSIBLE_CONFIG',
    'SSH_AUTH_SOCK',
    'jms_x',
    'LC_ALL'
  ]) {
    assert.equal(envNameError(name), 'denied', name)
  }
})

test('variable names follow the parameter rules and spare JumpServer variables', () => {
  assert.equal(varNameError('region'), '')
  assert.equal(varNameError('jms_region'), '')
  assert.equal(varNameError('ansible_host'), 'ansible')
  assert.equal(varNameError('jms_ansible_user'), 'ansible')
  assert.equal(varNameError('username'), 'reserved')
  assert.equal(varNameError('jms_asset'), 'reserved')
  assert.equal(varNameError('custom_become_pass'), 'reserved')
  assert.equal(varNameError('a b'), 'format')
  assert.equal(injectorNameError('env', 'region'), '')
  assert.equal(injectorNameError('file_env', 'PATH'), 'denied')
  assert.equal(injectorNameError('extra_vars', 'PATH'), '')
  assert.equal(injectorNameError('file_extra_vars', 'ansible_x'), 'ansible')
})

test('hidden words of playbooks', () => {
  assert.equal(hiddenInPlaybooks('api_token'), true)
  assert.equal(hiddenInPlaybooks('DB_Password'), true)
  assert.equal(hiddenInPlaybooks('region'), false)
  assert.equal(hiddenInPlaybooks('http_auth'), false)
  assert.equal(hiddenInPlaybooks('region', ['reg']), true)
})

test('kind field mapping', () => {
  assert.equal(findKind(KINDS, 'git').label, 'Git')
  assert.equal(findKind(KINDS, { value: 'generic', label: 'Generic' }).value, 'generic')
  assert.equal(findKind(KINDS, 'nope'), null)
  assert.deepEqual(
    credentialFields(findKind(KINDS, 'http_token')).map((field) => field.name),
    ['token', 'header']
  )
  const generic = credentialFields(findKind(KINDS, 'generic'), ['api_key'])
  assert.deepEqual(generic, [
    {
      name: 'api_key',
      label: 'api_key',
      secret: true,
      required: false,
      multiline: false,
      default: ''
    }
  ])
  assert.deepEqual(credentialFields(null), [])
  // Injectors can use the stored and new fields of generic credentials, not removed ones.
  const kind = findKind(KINDS, 'generic')
  assert.deepEqual(credentialFieldNames(kind, { b: 'x', a: null, 'bad name': 'y' }, ['a', 'c']), [
    'c',
    'b'
  ])
  assert.deepEqual(credentialFieldNames(findKind(KINDS, 'git'), {}, []), [
    'username',
    'password',
    'ssh_key'
  ])
})

test('credential inputs payload keeps stored secrets and clears removed fields', () => {
  const git = credentialFields(findKind(KINDS, 'git'))
  // Updates: untouched secrets are omitted; replaced ones are sent; null clears.
  assert.deepEqual(
    credentialInputsPayload(
      git,
      { username: 'bob', ssh_key: null },
      {
        set: ['username', 'password', 'ssh_key']
      }
    ),
    { inputs: { username: 'bob' }, clear_inputs: ['ssh_key'] }
  )
  assert.deepEqual(credentialInputsPayload(git, { password: '' }, { set: ['password'] }), {
    inputs: {},
    clear_inputs: []
  })
  assert.deepEqual(credentialInputsPayload(git, { password: 'new' }, { set: ['password'] }), {
    inputs: { password: 'new' },
    clear_inputs: []
  })
  // New credentials send defaults and never clear_inputs.
  const token = credentialFields(findKind(KINDS, 'http_token'))
  assert.deepEqual(credentialInputsPayload(token, { token: 't' }, { creating: true }), {
    inputs: { token: 't', header: 'Authorization' }
  })
  assert.equal(fieldState(git[1], {}, ['password']), 'set')
  assert.equal(fieldState(git[1], { password: '' }, ['password']), 'replacing')
  assert.equal(fieldState(git[1], { password: null }, ['password']), 'cleared')
  assert.equal(fieldState(git[0], {}, ['username']), 'edit')
  assert.equal(fieldState(git[1], {}, []), 'edit')
})

test('credential input errors', () => {
  const token = findKind(KINDS, 'http_token')
  assert.deepEqual(credentialInputErrors(token, {}, { creating: true }), { token: 'required' })
  assert.deepEqual(credentialInputErrors(token, {}, { set: ['token'] }), {})
  assert.deepEqual(credentialInputErrors(token, { token: null }, { set: ['token'] }), {
    token: 'required'
  })
  const generic = findKind(KINDS, 'generic')
  assert.deepEqual(credentialInputErrors(generic, {}, { creating: true }), { _: 'empty' })
  assert.deepEqual(credentialInputErrors(generic, { key: '' }, { creating: true }), {
    key: 'required'
  })
  assert.deepEqual(credentialInputErrors(generic, { 'a-b': 'x', ok: 'y' }), { 'a-b': 'format' })
  assert.deepEqual(credentialInputErrors(generic, { old: '' }, { set: ['old'] }), {})
})

test('injector serialization round-trips and drops incomplete rows', () => {
  const injectors = {
    env: { GIT_USERNAME: 'username' },
    file_env: { GIT_SSH_KEY_FILE: 'ssh_key' },
    extra_vars: { user: 'username' }
  }
  const rows = injectorRows(injectors)
  assert.deepEqual(rows, [
    { type: 'env', name: 'GIT_USERNAME', field: 'username' },
    { type: 'extra_vars', name: 'user', field: 'username' },
    { type: 'file_env', name: 'GIT_SSH_KEY_FILE', field: 'ssh_key' }
  ])
  assert.deepEqual(serializeInjectors(rows), injectors)
  assert.deepEqual(
    serializeInjectors([
      ...rows,
      { type: 'env', name: ' ', field: 'username' },
      { type: 'env', name: 'X', field: '' },
      { type: 'bogus', name: 'Y', field: 'username' },
      { type: 'file_extra_vars', name: ' key_path ', field: 'ssh_key' }
    ]),
    { ...injectors, file_extra_vars: { key_path: 'ssh_key' } }
  )
  assert.deepEqual(serializeInjectors([]), {})
  assert.deepEqual(injectorRows(null), [])
  assert.equal(
    injectorSummary(injectors),
    'env GIT_USERNAME, extra_vars user, file_env GIT_SSH_KEY_FILE'
  )
})

test('injector row errors', () => {
  const rows = [
    { type: 'env', name: 'API', field: 'token' },
    { type: 'env', name: 'PATH', field: 'token' },
    { type: 'file_env', name: 'api', field: 'token' },
    { type: 'extra_vars', name: 'token', field: 'gone' },
    { type: 'extra_vars', name: 'jms_x', field: 'token' },
    { type: 'file_extra_vars', name: 'x', field: 'token' },
    { type: 'extra_vars', name: 'jms_username', field: 'token' }
  ]
  assert.deepEqual(injectorRowErrors(rows, ['token']), {
    1: 'denied',
    2: 'duplicate',
    3: 'field',
    5: 'duplicate',
    6: 'reserved'
  })
})

test('variable rows: validation, order and serialization', () => {
  const rows = [
    { name: 'region', value: 'cn', secret: false },
    { name: 'jms_region', value: 'us', secret: false },
    { name: 'pw', value: '', secret: true, stored: true },
    { name: 'new_pw', value: '', secret: true },
    { name: '', value: 'ignored', secret: false },
    { name: 'ansible_user', value: 'x', secret: false }
  ]
  assert.deepEqual(variableRowErrors(rows), { 1: 'duplicate', 3: 'value', 5: 'ansible' })
  assert.deepEqual(serializeVariables(rows), [
    { name: 'region', value: 'cn', secret: false },
    { name: 'jms_region', value: 'us', secret: false },
    { name: 'pw', value: '', secret: true },
    { name: 'new_pw', value: '', secret: true },
    { name: 'ansible_user', value: 'x', secret: false }
  ])
  assert.deepEqual(
    serializeVariables([
      { name: ' n ', value: 3 },
      { name: 'b', value: true }
    ]),
    [
      { name: 'n', value: 3, secret: false },
      { name: 'b', value: true, secret: false }
    ]
  )
  assert.deepEqual(errorsByRow(rows, { pw: 'Enter the value', region: ['x', 'y'] }), {
    0: 'x y',
    2: 'Enter the value'
  })
  assert.deepEqual(errorsByRow(rows, 'text'), {})
  assert.deepEqual(moveItem(['a', 'b', 'c'], 2, -1), ['a', 'c', 'b'])
  assert.deepEqual(moveItem(['a', 'b'], 0, -1), ['a', 'b'])
})

test('bindings of job templates', () => {
  assert.deepEqual(bindingIds([{ id: 'a', name: 'A' }, 'b', { id: 'a' }, null]), ['a', 'b'])
  assert.deepEqual(
    providedBy([
      { name: 'jms_region', variable_set: { id: '1', name: 'base' } },
      { name: 'tier', variable_set: { id: '2', name: 'prod' } }
    ]),
    { region: 'base', tier: 'prod' }
  )
  // Later variable sets win, as at run time.
  assert.deepEqual(
    providedByVariableSets([
      { name: 'base', variables: [{ name: 'region' }, { name: 'tier' }] },
      { name: 'prod', variables: [{ name: 'jms_tier' }] }
    ]),
    { region: 'base', tier: 'prod' }
  )
})

test('revision diffs show binding names, ids when unknown', () => {
  const names = {
    variable_sets: [{ id: 'v1', name: 'base' }],
    credentials: [{ id: 'c1', name: 'git' }]
  }
  assert.equal(formatFieldValue('variable_sets', ['v1', 'v2'], names), 'base\nv2')
  assert.equal(formatFieldValue('credentials', ['c1'], names), 'git')
  assert.equal(formatFieldValue('inventory_credentials', ['c1', 'c2'], names), 'git\nc2')
  assert.equal(formatFieldValue('credentials', null, names), '')
  const rows = diffFieldRows(
    { fields: [{ field: 'credentials', from: null, to: ['c1'] }] },
    { credentials: 'Credentials' },
    names
  )
  assert.deepEqual(rows, [
    { field: 'credentials', label: 'Credentials', from: '', to: 'git', diff: '' }
  ])
})
