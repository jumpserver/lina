// Credentials and variable sets of a workspace (see the backend's ops.credentials): the
// fields of each credential kind, how runs receive them (injectors), and the variables of
// variable sets. Kept free of app imports so it can be unit tested with the Node test runner.

export const SECRET_MASK = '******'
export const KINDS_URL = '/api/v1/ops/credentials/kinds/'
export const INJECTOR_TYPES = ['env', 'extra_vars', 'file_env', 'file_extra_vars']
// Environment variables versus Ansible extra vars: their names follow different rules.
export const ENV_INJECTOR_TYPES = ['env', 'file_env']

export const NAME_RE = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/
const VAR_PREFIX = 'jms_'

// Environment variables a credential may not set (the backend's DENIED_ENV_*).
export const DENIED_ENV_NAMES = Object.freeze([
  'PATH',
  'HOME',
  'USER',
  'LOGNAME',
  'SHELL',
  'PWD',
  'OLDPWD',
  'TMPDIR',
  'TMP',
  'TEMP',
  'IFS',
  'ENV',
  'BASH_ENV',
  'PS4',
  'PROMPT_COMMAND',
  'SHELLOPTS',
  'BASHOPTS',
  'CDPATH',
  'GLOBIGNORE',
  'GIT_SSH',
  'GIT_SSH_COMMAND',
  'GIT_ASKPASS',
  'GIT_EXEC_PATH',
  'EDITOR',
  'VISUAL',
  'PAGER',
  'REQUESTS_CA_BUNDLE',
  'CURL_CA_BUNDLE',
  'GCONV_PATH',
  'LANG',
  'LANGUAGE',
  'TERM',
  'TZ'
])
export const DENIED_ENV_PREFIXES = Object.freeze([
  'LD_',
  'DYLD_',
  'PYTHON',
  'PERL',
  'RUBY',
  'NODE_',
  'MALLOC_',
  'ANSIBLE_',
  'BASH_FUNC_',
  'SSH_',
  'GIT_CONFIG',
  'KRB5',
  'SSL_CERT_',
  'LC_',
  'JMS_'
])

// Variables JumpServer sets itself for each host or run.
export const RESERVED_VAR_NAMES = Object.freeze([
  'jms_username',
  'jms_job_id',
  'jms_job_name',
  'jms_asset',
  'jms_account',
  'jms_gateway'
])
const RESERVED_VAR_PREFIXES = ['jms_custom_become']

export const PLAYBOOK_HIDDEN_WORDS = Object.freeze([
  'password',
  'secret',
  'token',
  'key',
  'passphrase',
  'become_pass',
  'private'
])

function prefixed(name) {
  return name.startsWith(VAR_PREFIX) ? name : `${VAR_PREFIX}${name}`
}

function unprefixed(name) {
  return name.startsWith(VAR_PREFIX) ? name.slice(VAR_PREFIX.length) : name
}

/**
 * Why an environment variable name cannot be used: '' when it can, `format` or `denied`.
 */
export function envNameError(name) {
  const text = String(name ?? '').trim()
  if (!NAME_RE.test(text)) return 'format'
  const upper = text.toUpperCase()
  if (DENIED_ENV_NAMES.includes(upper)) return 'denied'
  if (upper.endsWith('_PROXY')) return 'denied'
  if (DENIED_ENV_PREFIXES.some((prefix) => upper.startsWith(prefix))) return 'denied'
  return ''
}

/**
 * Why the name of a variable set variable or a credential extra var cannot be used: ''
 * when it can, `format`, `ansible` (Ansible's own variables) or `reserved` (JumpServer's).
 */
export function varNameError(name) {
  const text = String(name ?? '').trim()
  if (!NAME_RE.test(text)) return 'format'
  if (unprefixed(text).toLowerCase().startsWith('ansible_')) return 'ansible'
  const key = prefixed(text).toLowerCase()
  if (RESERVED_VAR_NAMES.includes(key)) return 'reserved'
  if (RESERVED_VAR_PREFIXES.some((prefix) => key.startsWith(prefix))) return 'reserved'
  return ''
}

// Why the target of an injector cannot be used, by injector type.
export function injectorNameError(type, name) {
  return ENV_INJECTOR_TYPES.includes(type) ? envNameError(name) : varNameError(name)
}

/**
 * Whether playbook tasks see the variable as ********: JumpServer's Ansible hides names
 * containing these words (ad hoc commands are rendered before Ansible and unaffected).
 */
export function hiddenInPlaybooks(name, words = PLAYBOOK_HIDDEN_WORDS) {
  const key = prefixed(String(name ?? '').trim()).toLowerCase()
  return (words || []).some((word) => key.includes(String(word).toLowerCase()))
}

// The metadata of a kind from the kinds API (`credentials/kinds/`).
export function findKind(kinds, value) {
  const key = value && typeof value === 'object' ? value.value : value
  return (Array.isArray(kinds) ? kinds : []).find((item) => item?.value === key) || null
}

/**
 * The fields of a credential: those of its kind, or for kinds with user fields
 * (generic) one secret field per name.
 */
export function credentialFields(kind, userFieldNames = []) {
  if (!kind) return []
  if (kind.user_fields) {
    return (userFieldNames || []).map((name) => ({
      name,
      label: name,
      secret: true,
      required: false,
      multiline: false,
      default: ''
    }))
  }
  return (kind.fields || []).map((field) => ({ ...field }))
}

/**
 * The state of each field in the form: `values` maps fields to what was entered, with
 * `null` for fields to remove. A secret field the user left alone is not in `values`.
 * `set` lists the fields the credential has.
 *
 * Returns `{ inputs, clear_inputs }` for the API: secrets left alone are omitted (the
 * server keeps them), new credentials send every field with a value.
 */
export function credentialInputsPayload(fields, values = {}, { set = [], creating = false } = {}) {
  const inputs = {}
  const clear = []
  const isSet = new Set(set || [])
  for (const field of fields || []) {
    const name = field.name
    const has = Object.prototype.hasOwnProperty.call(values || {}, name)
    const value = has ? values[name] : undefined
    if (value === null) {
      if (isSet.has(name)) clear.push(name)
      continue
    }
    if (value === undefined) {
      // New credentials start from the field default; updates keep what is stored.
      if (creating && field.default) inputs[name] = field.default
      continue
    }
    if (field.secret && value === '' && isSet.has(name)) continue
    inputs[name] = String(value)
  }
  return creating ? { inputs } : { inputs, clear_inputs: clear }
}

/**
 * The display state of a field: `set` (stored, shown as "set" with a replace action),
 * `replacing` (a new value is being entered), `cleared` (will be removed) or `edit`.
 */
export function fieldState(field, values = {}, set = []) {
  const name = field?.name
  const has = Object.prototype.hasOwnProperty.call(values || {}, name)
  if (has && values[name] === null) return 'cleared'
  if (field?.secret && (set || []).includes(name)) return has ? 'replacing' : 'set'
  return 'edit'
}

// Injectors as editor rows `[{ type, name, field }]`, in the order of INJECTOR_TYPES.
export function injectorRows(injectors) {
  const rows = []
  const source = injectors && typeof injectors === 'object' ? injectors : {}
  for (const type of INJECTOR_TYPES) {
    const mapping = source[type]
    if (!mapping || typeof mapping !== 'object') continue
    for (const [name, field] of Object.entries(mapping)) {
      rows.push({ type, name, field })
    }
  }
  return rows
}

/**
 * Editor rows as the API's injectors: `{ env: { NAME: field }, ... }`. Rows without a
 * name or field are skipped; empty types are left out.
 */
export function serializeInjectors(rows) {
  const result = {}
  for (const row of rows || []) {
    const type = row?.type
    const name = String(row?.name ?? '').trim()
    const field = row?.field
    if (!INJECTOR_TYPES.includes(type) || !name || !field) continue
    result[type] = { ...(result[type] || {}), [name]: field }
  }
  return result
}

/**
 * Problems of injector rows, by row index: `format`, `denied`, `ansible`, `reserved`,
 * `field` (no field chosen or the field no longer exists) or `duplicate`.
 */
export function injectorRowErrors(rows, fieldNames = []) {
  const errors = {}
  const fields = new Set(fieldNames || [])
  const env = new Set()
  const vars = new Set()
  ;(rows || []).forEach((row, index) => {
    const name = String(row?.name ?? '').trim()
    const error = injectorNameError(row?.type, name)
    if (error) {
      errors[index] = error
      return
    }
    if (!row?.field || !fields.has(row.field)) {
      errors[index] = 'field'
      return
    }
    const isEnv = ENV_INJECTOR_TYPES.includes(row.type)
    const key = isEnv ? name.toUpperCase() : prefixed(name)
    const seen = isEnv ? env : vars
    if (seen.has(key)) {
      errors[index] = 'duplicate'
      return
    }
    seen.add(key)
  })
  return errors
}

/**
 * Problems of variable set rows, by row index: name problems (see varNameError),
 * `duplicate`, or `value` (a new secret has no value). Rows marked `stored` are secrets
 * the set already has, which keep their value when left empty. Rows without a name are
 * dropped on save, not errors.
 */
export function variableRowErrors(rows) {
  const errors = {}
  const seen = new Set()
  ;(rows || []).forEach((row, index) => {
    const name = String(row?.name ?? '').trim()
    if (!name) return
    const error = varNameError(name)
    if (error) {
      errors[index] = error
      return
    }
    const key = prefixed(name)
    if (seen.has(key)) {
      errors[index] = 'duplicate'
      return
    }
    seen.add(key)
    if (row?.secret && !row?.value && !row?.stored) errors[index] = 'value'
  })
  return errors
}

// Numbers and booleans set through the API stay as they are; anything else is text.
function plainValue(value) {
  if (value === undefined || value === null) return ''
  return typeof value === 'number' || typeof value === 'boolean' ? value : String(value)
}

/**
 * Variables for the API: `[{ name, value, secret }]` in order. Secrets left empty send
 * '' and keep their stored value on the server.
 */
export function serializeVariables(rows) {
  return (rows || [])
    .map((row) => ({
      name: String(row?.name ?? '').trim(),
      value: plainValue(row?.value),
      secret: Boolean(row?.secret)
    }))
    .filter((row) => row.name)
}

// Server errors of variables, keyed by name, as row index -> message.
export function errorsByRow(rows, errors, key = 'name') {
  const result = {}
  if (!errors || typeof errors !== 'object' || Array.isArray(errors)) return result
  ;(rows || []).forEach((row, index) => {
    const name = String(row?.[key] ?? '').trim()
    const message = errors[name]
    if (message) result[index] = Array.isArray(message) ? message.join(' ') : String(message)
  })
  return result
}

// Moves an item of a list by `offset` places; the original is not changed.
export function moveItem(list, index, offset) {
  const items = Array.isArray(list) ? list.slice() : []
  const target = index + offset
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) return items
  const [item] = items.splice(index, 1)
  items.splice(target, 0, item)
  return items
}

// Bindings as ids for the API: `[{ id }]` or ids, in order, without duplicates.
export function bindingIds(items) {
  const ids = []
  for (const item of items || []) {
    const id = item && typeof item === 'object' ? item.id || item.pk || item.value : item
    if (id && !ids.includes(String(id))) ids.push(String(id))
  }
  return ids
}

/**
 * Which variable set provides each variable of a template, from the detail's
 * `binding_variables`: name without the jms_ prefix -> variable set name.
 */
export function providedBy(bindingVariables) {
  const result = {}
  for (const item of bindingVariables || []) {
    const name = unprefixed(String(item?.name ?? ''))
    if (name && item?.variable_set?.name) result[name] = item.variable_set.name
  }
  return result
}

/**
 * Names of binding ids for revision diffs: ids found in `known` (`[{id, name}]`) show
 * their name, others their id (deleted, or of a workspace the user cannot see).
 */
export function bindingNames(ids, known = []) {
  if (!Array.isArray(ids)) return ids
  const names = new Map((known || []).map((item) => [String(item.id), item.name]))
  return ids.map((id) => names.get(String(id)) || String(id))
}

/**
 * The fields of a credential the injectors can use: those of its kind, or for kinds
 * with user fields (generic) the stored ones and those being added, without the ones
 * being removed. `values` and `set` are as for credentialInputsPayload.
 */
export function credentialFieldNames(kind, values = {}, set = []) {
  if (!kind) return []
  if (!kind.user_fields) return (kind.fields || []).map((field) => field.name)
  const names = []
  for (const name of [...(set || []), ...Object.keys(values || {})]) {
    if (!name || names.includes(name) || values?.[name] === null) continue
    if (!NAME_RE.test(name)) continue
    names.push(name)
  }
  return names
}

/**
 * Problems of the entered inputs, by field: `required` (a required field of a new
 * credential, or a new user field, has no value), `format` (a user field name) or
 * `empty` (a credential with user fields has none).
 */
export function credentialInputErrors(kind, values = {}, { set = [], creating = false } = {}) {
  const errors = {}
  if (!kind) return errors
  const isSet = new Set(set || [])
  if (kind.user_fields) {
    for (const [name, value] of Object.entries(values || {})) {
      if (value === null) continue
      if (!NAME_RE.test(name)) errors[name] = 'format'
      else if (!isSet.has(name) && !value) errors[name] = 'required'
    }
    if (!credentialFieldNames(kind, values, set).length) errors._ = 'empty'
    return errors
  }
  for (const field of kind.fields || []) {
    if (!field.required) continue
    const value = values?.[field.name]
    const stored = isSet.has(field.name) && !creating
    if (value === null || (!stored && !value && !field.default)) errors[field.name] = 'required'
  }
  return errors
}

// Where a credential's values go, in short: `env GIT_USERNAME, extra_vars http_auth`.
export function injectorSummary(injectors) {
  return injectorRows(injectors)
    .map((row) => `${row.type} ${row.name}`)
    .join(', ')
}

/**
 * Which variable set provides each variable, from bound variable sets in order (later
 * ones win, as at run time): name without the jms_ prefix -> variable set name.
 * `sets` are `[{ name, variables: [{ name }] }]`.
 */
export function providedByVariableSets(sets) {
  const result = {}
  for (const set of sets || []) {
    for (const item of set?.variables || []) {
      const name = unprefixed(String(item?.name ?? ''))
      if (name) result[name] = set.name
    }
  }
  return result
}

// The two APIs have independent permissions and ID namespaces. Keep the namespace
// on the picker key only, never on a saved reference or a route.
export const structuredKinds = [
  'username_password',
  'ssh_key',
  'vault',
  'git',
  'http_token',
  'generic'
]

export function variableType(item) {
  if (item.kind) return item.kind.value || item.kind
  const entries = item.variables || []
  if (
    entries.length !== 1 ||
    entries[0].name !== item.name ||
    typeof entries[0].value !== 'string'
  ) {
    return 'bundle'
  }
  return entries[0].secret ? 'secret' : 'text'
}

export function variableTypeLabel(t, type) {
  if (type === 'bundle') return t('OpsVariableSet.Bundle')
  if (type === 'text' || type === 'secret') return t('OpsJobParameters.Types.' + type)
  return t('OpsCredential.Kinds.' + type)
}

export function variableReferences({ variable_sets, credentials }) {
  const refs = (items, prefix) =>
    (items || []).map((item) => ({
      id: prefix + (item?.id || item),
      name: item?.name || String(item?.id || item)
    }))
  return [...refs(variable_sets, 'v:'), ...refs(credentials, 'c:')]
}

export function writeVariableReferences(data) {
  const keys = bindingIds(data.references ?? variableReferences(data))
  data.variable_sets = keys.filter((key) => key.startsWith('v:')).map((key) => key.slice(2))
  data.credentials = keys.filter((key) => key.startsWith('c:')).map((key) => key.slice(2))
  delete data.references
}

export async function loadWorkspaceVariables(vm, signal) {
  async function load(model, path, prefix) {
    if (!vm.$hasPerm('ops.view_' + model)) return []
    const rows = []
    while (true) {
      const data = await vm.$axios.get('/api/v1/ops/' + path + '/', {
        signal,
        params: { limit: 200, offset: rows.length, order: 'name' }
      })
      const page = Array.isArray(data) ? data : data.results
      for (const item of page) {
        rows.push({ ...item, model, path, key: prefix + item.id, type: variableType(item) })
      }
      if (!page.length || (!data.next && !(rows.length < data.count))) break
    }
    return rows
  }
  const rows = await Promise.all([
    load('variableset', 'variable-sets', 'v:'),
    load('credential', 'credentials', 'c:')
  ])
  return rows.flat().sort((a, b) => a.name.localeCompare(b.name))
}

export function variableGroups(rows) {
  const groups = new Map()
  for (const row of rows) {
    if (!row.group) continue
    if (!groups.has(row.group)) groups.set(row.group, [])
    groups.get(row.group).push(row.key)
  }
  return Array.from(groups, ([name, keys]) => ({ name, keys }))
}

// Apply the common list controls once, after combining both namespaces.
export function workspaceVariablePage(rows, url) {
  const params = new URL(url, 'http://localhost').searchParams
  const fields = ['name', 'group', 'comment']
  let filtered = rows
  for (const [filter, query] of params) {
    const [name, op] = filter.split('__')
    if (!query) continue
    if (name === 'type') filtered = filtered.filter((row) => row.type === query)
    else if (fields.includes(name) || name === 'search') {
      // TagSearch joins successive search chips with commas and alternatives with pipes.
      const groups = query
        .toLowerCase()
        .split(',')
        .map((batch) =>
          batch
            .split('|')
            .map((term) => term.trim())
            .filter(Boolean)
        )
      const keys = name === 'search' ? fields : [name]
      filtered = filtered.filter((row) => {
        const match = (term) =>
          keys.some((key) =>
            String(row[key] || '')
              .toLowerCase()
              .includes(term)
          )
        return groups.every((terms) =>
          op === 'icontains_all' ? terms.every(match) : terms.some(match)
        )
      })
    }
  }
  const order = params.get('order') || 'name'
  const key = order.replace(/^-/, '')
  if (['name', 'group', 'type', 'date_updated'].includes(key)) {
    const direction = order.startsWith('-') ? -1 : 1
    filtered = [...filtered].sort(
      (a, b) => direction * String(a[key] || '').localeCompare(String(b[key] || ''))
    )
  }
  const start = Number(params.get('offset')) || 0
  const limit = Number(params.get('limit')) || 15
  return { count: filtered.length, results: filtered.slice(start, start + limit) }
}
