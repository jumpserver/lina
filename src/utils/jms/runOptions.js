// Ansible run options of jobs (backend: ops/run_options.py). Jobs keep defaults; a run may
// override them. Kept free of app imports so it can be unit tested with the Node test runner.

export const MAX_FORKS = 100
export const MAX_VERBOSITY = 4
export const TAG_PATTERN = /^[\p{L}\p{N}_.-]{1,64}$/u
export const PLAYBOOK_ONLY_OPTIONS = ['tags', 'skip_tags']

// Form fields of the job form, one per option, packed into `run_options` on submit.
export const RUN_OPTION_FIELDS = {
  run_check: 'check',
  run_diff: 'diff',
  run_limit: 'limit',
  run_tags: 'tags',
  run_skip_tags: 'skip_tags',
  run_forks: 'forks',
  run_verbosity: 'verbosity'
}

// Job types come as 'playbook' from forms and as { value: 'playbook', label } from the API.
function typeValue(jobType) {
  return jobType && typeof jobType === 'object' ? jobType.value : jobType
}

export function supportsRunOptions(jobType) {
  const type = typeValue(jobType)
  return type === 'adhoc' || type === 'playbook'
}

export function supportsTags(jobType) {
  return typeValue(jobType) === 'playbook'
}

function cleanList(value) {
  const items = Array.isArray(value) ? value : String(value ?? '').split(/[\s,]+/)
  const seen = []
  for (const item of items) {
    const text = String(item ?? '').trim()
    if (text && !seen.includes(text)) seen.push(text)
  }
  return seen
}

/**
 * Options reduced to the ones that apply to the job type and differ from the defaults,
 * matching what the backend stores. Unknown keys are dropped.
 */
export function cleanRunOptions(options, jobType) {
  if (!supportsRunOptions(jobType) || !options) return {}
  const cleaned = {}
  const forks = Number(options.forks)
  if (Number.isInteger(forks) && forks >= 1) cleaned.forks = Math.min(forks, MAX_FORKS)
  if (options.check) cleaned.check = true
  if (options.diff) cleaned.diff = true
  if (supportsTags(jobType)) {
    for (const key of PLAYBOOK_ONLY_OPTIONS) {
      const values = cleanList(options[key])
      if (values.length) cleaned[key] = values
    }
  }
  const limit = cleanList(options.limit)
  if (limit.length) cleaned.limit = limit
  const verbosity = Number(options.verbosity)
  if (Number.isInteger(verbosity) && verbosity > 0) {
    cleaned.verbosity = Math.min(verbosity, MAX_VERBOSITY)
  }
  return cleaned
}

// Job form values for stored options.
export function unpackRunOptions(options) {
  const values = {}
  for (const [field, key] of Object.entries(RUN_OPTION_FIELDS)) {
    const value = options?.[key]
    if (key === 'check' || key === 'diff') values[field] = Boolean(value)
    else if (key === 'tags' || key === 'skip_tags' || key === 'limit') {
      values[field] = Array.isArray(value) ? [...value] : []
    } else if (key === 'verbosity') values[field] = Number(value) || 0
    else values[field] = value ?? undefined
  }
  return values
}

// `run_options` from job form values; the per-option fields are removed from `values`.
export function packRunOptions(values, jobType) {
  const options = {}
  for (const [field, key] of Object.entries(RUN_OPTION_FIELDS)) {
    if (field in values) options[key] = values[field]
    delete values[field]
  }
  return cleanRunOptions(options, jobType)
}

// Preserve omitted fields. Send explicit empty values only when clearing a published default.
export function runOptionOverrides(values, defaults, jobType) {
  const original = cleanRunOptions(defaults, jobType)
  const next = packRunOptions({ ...values }, jobType)
  const overrides = {}
  const cleared = {
    check: false,
    diff: false,
    tags: [],
    skip_tags: [],
    limit: [],
    forks: null,
    verbosity: 0
  }
  for (const [field, key] of Object.entries(RUN_OPTION_FIELDS)) {
    if (!(field in values) || JSON.stringify(original[key]) === JSON.stringify(next[key])) continue
    overrides[key] = next[key] ?? cleared[key]
  }
  return overrides
}

// Tag names the backend accepts; the rest are reported to the user.
export function invalidTags(tags) {
  return cleanList(tags).filter((tag) => !TAG_PATTERN.test(tag))
}

// Short labels of the options a run used, for execution details: [{ key, value }].
export function describeRunOptions(options) {
  const items = []
  if (!options) return items
  if (options.check) items.push({ key: 'check', value: true })
  if (options.diff) items.push({ key: 'diff', value: true })
  if (options.forks) items.push({ key: 'forks', value: options.forks })
  for (const key of ['tags', 'skip_tags', 'limit']) {
    if (Array.isArray(options[key]) && options[key].length) {
      items.push({ key, value: options[key].join(', ') })
    }
  }
  if (options.verbosity) {
    items.push({ key: 'verbosity', value: `-${'v'.repeat(options.verbosity)}` })
  }
  return items
}

export function isDryRun(execution) {
  return Boolean(execution?.run_options?.check)
}

export function runOptionsText(options, t) {
  const labels = {
    check: t('OpsRunOptions.DryRun'),
    diff: t('OpsRunOptions.Diff'),
    forks: t('OpsRunOptions.Forks'),
    tags: t('OpsRunOptions.Tags'),
    skip_tags: t('OpsRunOptions.SkipTags'),
    limit: t('OpsRunOptions.Limit'),
    verbosity: t('OpsRunOptions.Verbosity')
  }
  const items = describeRunOptions(options)
  if (!items.length) return t('OpsRunOptions.DefaultOptions')
  return items
    .map(({ key, value }) => (value === true ? labels[key] : `${labels[key]}: ${value}`))
    .join(' · ')
}
