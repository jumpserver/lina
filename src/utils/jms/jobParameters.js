// Job parameters (see the backend's ops.parameters): definitions, run form fields and display.
// Kept free of app imports so it can be unit tested with the Node test runner.

export const SECRET_MASK = '******'
export const PARAMETER_PREFIX = 'jms_'

export const PARAMETER_TYPES = [
  'text',
  'textarea',
  'number',
  'bool',
  'select',
  'multi_select',
  'secret'
]
export const OPTION_TYPES = ['select', 'multi_select']
export const LENGTH_TYPES = ['text', 'textarea', 'secret']
export const PATTERN_TYPES = ['text', 'textarea', 'secret']

// Editor fields holding one rule each; the dialog sends them together as `rules`.
export const RULE_FIELDS = {
  rule_min_length: 'min_length',
  rule_max_length: 'max_length',
  rule_pattern: 'pattern',
  rule_pattern_message: 'pattern_message',
  rule_min: 'min',
  rule_max: 'max',
  rule_integer: 'integer'
}

// Editor fields holding the default of each type, sent as `default_value`.
export const DEFAULT_FIELDS = {
  text: 'default_text',
  textarea: 'default_textarea',
  number: 'default_number',
  bool: 'default_bool',
  select: 'default_select',
  multi_select: 'default_multi_select'
}

const RULES_BY_TYPE = {
  text: ['min_length', 'max_length', 'pattern', 'pattern_message'],
  textarea: ['min_length', 'max_length', 'pattern', 'pattern_message'],
  secret: ['min_length', 'max_length', 'pattern', 'pattern_message'],
  number: ['min', 'max', 'integer']
}

export function typeOf(variable) {
  const type = variable?.type
  const value = type && typeof type === 'object' ? type.value : type
  return PARAMETER_TYPES.includes(value) ? value : 'text'
}

export function unprefixed(name) {
  const text = String(name || '')
  return text.startsWith(PARAMETER_PREFIX) ? text.slice(PARAMETER_PREFIX.length) : text
}

// "label:value" lines; a line without a colon uses the text as both.
export function parseOptions(text) {
  const lines = String(text || '').split('\n')
  const options = []
  for (const raw of lines) {
    const line = raw.trim()
    if (!line) continue
    const index = line.indexOf(':')
    const label = (index === -1 ? line : line.slice(0, index)).trim()
    const value = (index === -1 ? line : line.slice(index + 1)).trim()
    if (value) options.push({ label: label || value, value })
  }
  return options
}

// The definition editor accepts literal values, including commas. The run
// form still renders choices and the API still receives an array for multi-select.
export function choiceDefaults(type, input) {
  if (type === 'select') return String(input ?? '').trim()
  const lines = Array.isArray(input) ? input : String(input ?? '').split('\n')
  return [...new Set(lines.map((value) => String(value).trim()).filter(Boolean))]
}

export function validChoiceDefault(type, input, options) {
  const allowed = new Set(parseOptions(options).map((item) => item.value))
  const values = choiceDefaults(type, input)
  return Array.isArray(values)
    ? values.every((value) => allowed.has(value))
    : !values || allowed.has(values)
}

function isEmpty(value) {
  return value === undefined || value === null || value === ''
}

function toNumber(value) {
  if (isEmpty(value)) return undefined
  const number = Number(value)
  return Number.isFinite(number) ? number : undefined
}

function defaultFor(type, value) {
  if (type === 'bool') return value === true || value === 'true'
  if (type === 'multi_select') {
    if (Array.isArray(value)) return value
    if (isEmpty(value)) return []
    try {
      const parsed = JSON.parse(value)
      return Array.isArray(parsed) ? parsed.map(String) : []
    } catch {
      return String(value).split(',').filter(Boolean)
    }
  }
  if (type === 'number') return toNumber(value)
  return isEmpty(value) ? '' : String(value)
}

/** The editor form of a saved or new variable: defaults and rules spread into fields. */
export function toEditorForm(variable) {
  const source = variable || {}
  const type = typeOf(source)
  const rules = source.rules || {}
  const legacy = source.text_default_value ?? source.select_default_value
  const value = source.default_value !== undefined ? source.default_value : legacy
  const form = {
    usage: rules.usage || 'parameter',
    credential_kind: rules.credential_kind || 'generic',
    name: source.name || '',
    var_name: unprefixed(source.var_name),
    type,
    group: source.group || '',
    tips: source.tips || '',
    required: Boolean(source.required),
    extra_args: source.extra_args || '',
    secret_default: '',
    clear_secret_default: false,
    has_secret_default: Boolean(source.has_secret_default),
    rule_min_length: rules.min_length ?? undefined,
    rule_max_length: rules.max_length ?? undefined,
    rule_pattern: rules.pattern || '',
    rule_pattern_message: rules.pattern_message || '',
    rule_min: rules.min ?? undefined,
    rule_max: rules.max ?? undefined,
    rule_integer: rules.integer ?? true
  }
  for (const [kind, field] of Object.entries(DEFAULT_FIELDS)) {
    form[field] = defaultFor(kind, kind === type ? value : undefined)
  }
  form.default_multi_select = form.default_multi_select.join('\n')
  return form
}

/** What the job or template saves for a variable built in the editor. */
export function fromEditorForm(form, previous = {}) {
  const type = ['environment', 'credential'].includes(form.usage) ? 'text' : typeOf(form)
  const rules = {}
  if (form.usage === 'environment') rules.usage = 'environment'
  if (form.usage === 'credential') {
    rules.usage = 'credential'
    rules.credential_kind = form.credential_kind
  }
  for (const key of form.usage === 'credential' ? [] : RULES_BY_TYPE[type] || []) {
    const field = Object.keys(RULE_FIELDS).find((name) => RULE_FIELDS[name] === key)
    let value = form[field]
    if (key === 'integer') {
      rules.integer = value !== false
      continue
    }
    if (['min_length', 'max_length', 'min', 'max'].includes(key)) value = toNumber(value)
    if (!isEmpty(value)) rules[key] = value
  }
  const variable = {
    ...previous,
    name: form.name,
    var_name: unprefixed(form.var_name),
    type,
    group: (form.group || '').trim(),
    tips: form.tips || '',
    required: Boolean(form.required),
    extra_args: OPTION_TYPES.includes(type) ? form.extra_args || '' : '',
    rules
  }
  delete variable.text_default_value
  delete variable.select_default_value
  delete variable.secret_default
  delete variable.clear_secret_default
  if (type === 'secret') {
    variable.default_value = null
    if (form.secret_default) {
      variable.secret_default = form.secret_default
      variable.has_secret_default = true
    } else if (form.clear_secret_default) {
      variable.clear_secret_default = true
      variable.has_secret_default = false
    }
  } else {
    const input = form[DEFAULT_FIELDS[type]]
    variable.default_value =
      form.usage === 'credential'
        ? null
        : OPTION_TYPES.includes(type)
          ? choiceDefaults(type, input)
          : defaultFor(type, input)
    if (type === 'number' && variable.default_value === undefined) variable.default_value = null
    variable.has_secret_default = false
  }
  return variable
}

/** A template's variable as a new job variable: same definition, no ids, no secret value. */
export function copyTemplateVariable(variable) {
  const copy = { ...variable }
  for (const key of [
    'id',
    'job',
    'adhoc',
    'playbook',
    'job_template',
    'script',
    'project',
    'creator',
    'created_by',
    'date_created',
    'date_updated',
    'form_data',
    'secret_default',
    'has_secret_default'
  ]) {
    delete copy[key]
  }
  copy.type = typeOf(variable)
  return copy
}

/** Run form groups in definition order; parameters without a group come first. */
export function groupFields(formData) {
  const groups = new Map([['', []]])
  for (const item of formData || []) {
    const group = (item?.group || '').trim()
    if (!groups.has(group)) groups.set(group, [])
    groups.get(group).push(item.var_name)
  }
  return [...groups.entries()].filter(([, names]) => names.length)
}

/** Run form controls by parameter type; `t` translates the hints. */
export function runFieldMeta(item, t = (key) => key) {
  const type = typeOf(item)
  const rules = item?.extra_args || {}
  const meta = { helpTextAsTip: false }
  if (type === 'number') {
    const integer = rules.integer !== false
    meta.type = 'input-number'
    meta.el = {
      min: toNumber(rules.min) ?? -Infinity,
      max: toNumber(rules.max) ?? Infinity,
      step: integer ? 1 : 0.1,
      precision: integer ? 0 : undefined,
      controlsPosition: 'right',
      valueOnClear: null
    }
  } else if (type === 'bool') {
    meta.type = 'switch'
    meta.el = {}
  } else if (type === 'multi_select') {
    const options = parseOptions(rules.options)
    if (options.length > 4) {
      meta.type = 'select'
      meta.options = options
      meta.el = { multiple: true, filterable: true, clearable: true }
    }
  } else if (type === 'secret') {
    meta.el = {
      type: 'password',
      showPassword: true,
      autocomplete: 'new-password',
      placeholder: item?.has_default ? t('OpsJobParameters.SecretKeepDefault') : ''
    }
  } else if (type === 'textarea') {
    meta.el = { type: 'textarea', rows: 4 }
  }
  return meta
}

/** Errors the server returned for run parameters, keyed by the run form's field names. */
export function parameterErrors(error) {
  const data = error?.response?.data || error?.data || error || {}
  const errors = data.parameters
  if (!errors || typeof errors !== 'object' || Array.isArray(errors)) return {}
  return Object.fromEntries(
    Object.entries(errors).map(([key, value]) => [
      unprefixed(key),
      Array.isArray(value) ? value.join(' ') : String(value)
    ])
  )
}

/** A parameter value as shown in lists and the execution detail. */
export function formatParameterValue(value, { yes = 'true', no = 'false' } = {}) {
  if (value === true) return yes
  if (value === false) return no
  if (value === null || value === undefined || value === '') return '-'
  if (Array.isArray(value)) return value.length ? value.join(', ') : '-'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

/** The default shown in a variable list: secrets only say whether one is set. */
export function displayDefault(variable, labels = {}) {
  if (typeOf(variable) === 'secret') return variable?.has_secret_default ? SECRET_MASK : '-'
  const legacy = variable?.text_default_value ?? variable?.select_default_value
  const value = variable?.default_value !== undefined ? variable.default_value : legacy
  return formatParameterValue(value, labels)
}

/** Execution parameters as rows, labelled by the job's definitions when it still has them. */
export function parameterRows(parameters, variables = []) {
  const labels = Object.fromEntries(
    (variables || []).map((item) => [unprefixed(item.var_name), item.name || item.var_name])
  )
  return Object.entries(parameters || {}).map(([key, value]) => {
    const name = unprefixed(key)
    return { key, name, label: labels[name] || name, value, secret: value === SECRET_MASK }
  })
}

// Same-name job parameters supply values and display text. The code defines the input rules.
export function jobInputRows(inherited, own, mapping, providers, periodic) {
  const empty = (value) => isEmpty(value) || (Array.isArray(value) && !value.length)
  const definitions = new Map()
  for (const item of inherited || []) {
    const name = unprefixed(item.var_name)
    if (name) definitions.set(name, item)
  }
  const overrides = new Set()
  for (const item of own || []) {
    const name = unprefixed(item.var_name)
    if (!name) continue
    const source = definitions.get(name)
    if (source) {
      overrides.add(name)
      definitions.set(name, {
        ...source,
        name: item.name ?? source.name,
        tips: item.tips ?? source.tips,
        group: item.group ?? source.group,
        default_value: item.default_value,
        has_secret_default: item.has_secret_default
      })
    } else {
      definitions.set(name, item)
    }
  }
  return Array.from(definitions, ([name, item]) => {
    const rules = item.rules || item.extra_args || {}
    const rule = Object.hasOwn(mapping || {}, name) ? mapping[name] : {}
    const credential = rules.usage === 'credential'
    const type = typeOf(item)
    const source = credential ? 'credential' : rule.source || 'auto'
    const hasDefault =
      type === 'secret' ? Boolean(item.has_secret_default) : !empty(item.default_value)
    const key = source === 'variable' ? rule.name : name
    const provider = Object.hasOwn(providers, key) ? providers[key] : ''
    const auto = hasDefault ? 'default' : provider ? 'variable' : 'runtime'
    const effective = source === 'auto' ? auto : source
    const missing =
      (effective === 'runtime' && periodic && (source === 'runtime' || item.required)) ||
      (effective === 'variable' && !provider) ||
      (effective === 'default' && !hasDefault) ||
      (effective === 'value' && (type === 'secret' || empty(rule.value))) ||
      (credential && item.required && !rule.id)
    return {
      item,
      name,
      type,
      rules,
      rule,
      source,
      effective,
      hasDefault,
      provider,
      missing,
      overridden: overrides.has(name)
    }
  })
}
