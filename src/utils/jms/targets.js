// Targets of job templates and inventories (see the backend's ops.targets): ungrouped
// assets and nodes, groups (static assets and nodes, a selector of nodes, tags and
// platforms, group vars) and global vars. Inventories and inline targets share it.
// Kept free of app imports so it can be unit tested with the Node test runner.
import { variableRowErrors } from './credentials.js'

export const INVENTORIES_URL = '/api/v1/ops/inventories/'
// UI-only value, outside the allowed group name syntax.
export const RUNTIME_GROUP = '@runtime'
export const GROUP_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/
export const RESERVED_GROUP_NAMES = Object.freeze(['all', 'ungrouped'])
export const MAX_GROUPS = 50
export const MAX_TARGET_REFERENCES = 10000
export const SELECTOR_KEYS = Object.freeze(['nodes', 'labels', 'platforms'])
// Where a template's targets come from.
export const TARGET_MODES = Object.freeze({ inventory: 'inventory', inline: 'inline' })

export function emptyDefinition() {
  return { assets: [], nodes: [], groups: [], vars: {} }
}

export function emptyGroup(name = '') {
  return { name, assets: [], nodes: [], selector: {}, vars: {} }
}

// An id of `{ id }`, `{ pk }`, `{ value }` or a plain id; '' for nothing.
export function idOf(item) {
  if (item === null || item === undefined) return ''
  if (typeof item === 'object') return String(item.id ?? item.pk ?? item.value ?? '')
  return String(item)
}

export function idList(values) {
  const ids = new Set()
  for (const item of Array.isArray(values) ? values : []) {
    const id = idOf(item)
    if (id) ids.add(id)
  }
  return [...ids]
}

function platformIds(values) {
  return idList(values).map((id) => (/^\d+$/.test(id) ? Number(id) : id))
}

// Vars as `{ name: value }`, from that or the variable set format `[{ name, value }]`.
export function varsObject(vars) {
  if (Array.isArray(vars)) {
    const result = {}
    for (const item of vars) {
      const name = String(item?.name ?? '').trim()
      if (name) result[name] = item?.value ?? ''
    }
    return result
  }
  return vars && typeof vars === 'object' ? { ...vars } : {}
}

// Vars as editor rows `[{ name, value }]`.
export function varsRows(vars) {
  return Object.entries(varsObject(vars)).map(([name, value]) => ({ name, value }))
}

function cleanSelector(selector) {
  const result = {}
  const source = selector && typeof selector === 'object' ? selector : {}
  for (const key of SELECTOR_KEYS) {
    const ids = key === 'platforms' ? platformIds(source[key]) : idList(source[key])
    if (ids.length) result[key] = ids
  }
  return result
}

export function normalizeRanges(ranges) {
  return (Array.isArray(ranges) ? ranges : []).map((row) => ({
    kind: row.kind,
    ...(row.kind === 'assets' && row.required === true ? { required: true } : {}),
    ...(row.kind === 'selector'
      ? { selector: cleanSelector(row.selector) }
      : { ids: idList(row.ids) }),
    ...(row.group?.trim() ? { group: row.group.trim() } : {}),
    account: String(row.account ?? '').trim()
  }))
}

export function invalidRanges(ranges, requireAccount = false) {
  const rows = normalizeRanges(ranges)
  const singleAssets = requireAccount
    ? 0
    : rows.filter((row) => row.kind === 'assets' && row.ids.length === 1).length
  return (
    rows.length - singleAssets > MAX_GROUPS ||
    singleAssets > MAX_TARGET_REFERENCES ||
    rows.some(
      (row) =>
        (row.kind === 'selector'
          ? requireAccount || !hasSelector(row)
          : !['assets', 'nodes', 'labels'].includes(row.kind) || !row.ids.length) ||
        (row.group && (requireAccount || groupNameError(row.group))) ||
        (requireAccount && !row.account) ||
        /[,\n\r\0]/.test(row.account) ||
        row.account.length > 128
    )
  )
}

export function defaultAccountNames(value) {
  const names = Array.isArray(value) ? value : [value]
  return [...new Set(names.map((name) => String(name ?? '').trim()).filter(Boolean))]
}

// Retain the single-username wire format for existing inventories.
export function normalizeDefaultAccount(value) {
  const names = defaultAccountNames(value)
  return names.length > 1 ? names : names[0] || ''
}

/**
 * A definition in the shape the API takes: ids only, empty parts present, vars as
 * objects. Group order is kept; the server stores groups by name.
 */
export function normalizeDefinition(definition) {
  const source = definition && typeof definition === 'object' ? definition : {}
  return {
    ...('default_account' in source
      ? { default_account: normalizeDefaultAccount(source.default_account) }
      : {}),
    ...(source.ranges?.length ? { ranges: normalizeRanges(source.ranges) } : {}),
    assets: idList(source.assets),
    nodes: idList(source.nodes),
    groups: (Array.isArray(source.groups) ? source.groups : []).map((group) => ({
      name: String(group?.name ?? '').trim(),
      assets: idList(group?.assets),
      nodes: idList(group?.nodes),
      selector: cleanSelector(group?.selector),
      vars: varsObject(group?.vars)
    })),
    vars: varsObject(source.vars)
  }
}

export function isEmptyDefinition(definition) {
  const value = normalizeDefinition(definition)
  return (
    !value.ranges?.length &&
    !value.assets.length &&
    !value.nodes.length &&
    !value.groups.length &&
    !Object.keys(value.vars).length
  )
}

export function hasSelector(group) {
  return Object.keys(cleanSelector(group?.selector)).length > 0
}

// Counts like the backend's `summary`.
export function definitionSummary(definition) {
  const value = normalizeDefinition(definition)
  const assets = new Set(value.assets)
  const nodes = new Set(value.nodes)
  let vars = Object.keys(value.vars).length
  let selectors = 0
  for (const row of value.ranges || []) {
    if (row.kind === 'labels' || row.kind === 'selector') selectors++
    else row.ids.forEach((id) => (row.kind === 'assets' ? assets : nodes).add(id))
  }
  for (const group of value.groups) {
    group.assets.forEach((id) => assets.add(id))
    group.nodes.forEach((id) => nodes.add(id))
    vars += Object.keys(group.vars).length
    if (hasSelector(group)) selectors += 1
  }
  return {
    assets: assets.size,
    nodes: nodes.size,
    groups: value.groups.length,
    selectors,
    vars
  }
}

export function groupNames(definition) {
  return normalizeDefinition(definition)
    .groups.map((group) => group.name)
    .filter(Boolean)
}

/**
 * Why a group name cannot be used: `required`, `format`, `reserved` or `duplicate`
 * (`names` are the names of the other groups); '' when it can.
 */
export function groupNameError(name, names = []) {
  const text = String(name ?? '').trim()
  if (!text) return 'required'
  if (!GROUP_NAME_RE.test(text)) return 'format'
  if (RESERVED_GROUP_NAMES.includes(text.toLowerCase())) return 'reserved'
  if ((names || []).includes(text)) return 'duplicate'
  return ''
}

/**
 * Problems the browser can find, by path like the server's errors: `groups.0.name`
 * (a group name code), `groups.0.vars` / `vars` (`{ row index: var name code }`) and
 * `groups` (`too_many`).
 */
export function definitionErrors(definition) {
  const errors = {}
  const source = definition && typeof definition === 'object' ? definition : {}
  const groups = Array.isArray(source.groups) ? source.groups : []
  if (
    defaultAccountNames(source.default_account).some(
      (name) => /[,\n\r\0]/.test(name) || name.length > 128
    )
  ) {
    errors.default_account = 'invalid'
  }
  if (invalidRanges(source.ranges)) errors.ranges = 'invalid'
  if (groups.length > MAX_GROUPS) errors.groups = 'too_many'
  const seen = []
  groups.forEach((group, index) => {
    const name = String(group?.name ?? '').trim()
    const error = groupNameError(name, seen)
    if (error) errors[`groups.${index}.name`] = error
    seen.push(name)
    const varErrors = variableRowErrors(
      Array.isArray(group?.vars) ? group.vars : varsRows(group?.vars)
    )
    if (Object.keys(varErrors).length) errors[`groups.${index}.vars`] = varErrors
  })
  const varErrors = variableRowErrors(
    Array.isArray(source.vars) ? source.vars : varsRows(source.vars)
  )
  if (Object.keys(varErrors).length) errors.vars = varErrors
  return errors
}

function messageText(value) {
  if (value === null || value === undefined) return ''
  if (Array.isArray(value)) return value.map(messageText).filter(Boolean).join(' ')
  if (typeof value === 'object') return Object.values(value).map(messageText).join(' ')
  return String(value)
}

/**
 * Server errors of a definition field (`{ "groups.0.name": [...], "groups.1.vars":
 * { name: msg }, targets: [...] }`, or a plain message) by path. Var errors stay
 * objects (`{ name: message }`) so they show beside their rows; others become text.
 * A message for the whole definition is under `''`.
 */
export function serverErrorsByPath(errors) {
  const result = {}
  if (errors === null || errors === undefined || errors === '') return result
  if (typeof errors !== 'object' || Array.isArray(errors)) {
    result[''] = messageText(errors)
    return result
  }
  for (const [path, value] of Object.entries(errors)) {
    const key = path === 'targets' || path === 'definition' ? '' : path
    const isVars = key === 'vars' || /^groups\.\d+\.vars$/.test(key)
    if (isVars && value && typeof value === 'object' && !Array.isArray(value)) {
      result[key] = Object.fromEntries(
        Object.entries(value).map(([name, message]) => [name, messageText(message)])
      )
    } else {
      const text = messageText(value)
      result[key] = result[key] ? `${result[key]} ${text}` : text
    }
  }
  return result
}

// The errors of one group: `{ name, assets, nodes, selector, vars, group }` by field.
export function groupErrors(errorsByPath, index) {
  const prefix = `groups.${index}`
  const result = {}
  for (const [path, value] of Object.entries(errorsByPath || {})) {
    if (path === prefix) result.group = value
    else if (path.startsWith(`${prefix}.`)) {
      const field = path.slice(prefix.length + 1).split('.')[0]
      result[field] = value
    }
  }
  return result
}

/**
 * The target fields of a job template write. Inventories and inline targets exclude
 * each other, so switching sends both (`targets: {}` or `inventory: null`).
 */
export function templateTargetsPayload({ mode, inventory, inventoryRevision, targets }) {
  if (mode === TARGET_MODES.inventory) {
    const id = idOf(inventory)
    return {
      inventory: id || null,
      inventory_revision: id ? normalizeRevision(inventoryRevision) : null,
      targets: {}
    }
  }
  return { inventory: null, inventory_revision: null, targets: normalizeDefinition(targets) }
}

function normalizeRevision(value) {
  if (value === '' || value === null || value === undefined) return null
  const number = Number(value)
  return Number.isInteger(number) && number > 0 ? number : null
}

// Only static inline jobs have an exact asset count without evaluating the targets.
export function templateTargetLabel(job, t) {
  if (job.inventory) return job.inventory.name || idOf(job.inventory)
  const { groups, ranges, nodes, assets } = job.targets || job
  if (groups?.length || ranges?.length || nodes?.length) return t('OpsInventory.InlineTargets')
  return assets?.length ? t('OpsInventory.AssetsCount', { count: assets.length }) : '-'
}

export function templateTargetMode(template) {
  return idOf(template?.inventory) ? TARGET_MODES.inventory : TARGET_MODES.inline
}

/**
 * The inline targets of a template as loaded: `targets`, or (older responses) its
 * assets and nodes.
 */
export function templateTargets(template) {
  if (template?.targets && typeof template.targets === 'object') {
    return normalizeDefinition(template.targets)
  }
  return normalizeDefinition({ assets: template?.assets, nodes: template?.nodes })
}

// ----------------------------------------------------------------- display

/**
 * Display names of referenced ids: `refs` as the API returns them (`{ assets: { id: {
 * id, name, address } }, nodes, labels, platforms }`). Unknown ids (deleted, or not
 * visible) show as short ids.
 */
export function refName(refs, kind, id) {
  const item = refs?.[kind]?.[String(id)]
  if (!item) return shortId(id)
  if (kind === 'assets' && item.address && item.address !== item.name) {
    return `${item.name}(${item.address})`
  }
  return String(item.name ?? id)
}

export function shortId(id) {
  const text = String(id ?? '')
  return /^[0-9a-f-]{36}$/i.test(text) ? `${text.slice(0, 8)}…` : text
}

export function refNames(refs, kind, ids) {
  return idList(ids).map((id) => refName(refs, kind, id))
}

// Merges several `refs`; later ones win.
export function mergeRefs(...list) {
  const result = { assets: {}, nodes: {}, labels: {}, platforms: {} }
  for (const refs of list) {
    for (const kind of Object.keys(result)) Object.assign(result[kind], refs?.[kind] || {})
  }
  return result
}

function formatValue(value) {
  if (typeof value === 'string') return value
  return JSON.stringify(value)
}

/**
 * A group as text lines, ids shown by name. `labels` names the parts: `{ assets, nodes,
 * selector, labels, platforms, vars, none }`. One line per var, so diffs show the var.
 */
export function groupLines(group, refs, labels = {}) {
  const value = normalizeDefinition({ groups: [group] }).groups[0]
  const lines = []
  const list = (kind, ids) => refNames(refs, kind, ids).join(', ')
  if (value.assets.length) {
    lines.push(`${labels.assets || 'assets'}: ${list('assets', value.assets)}`)
  }
  if (value.nodes.length) lines.push(`${labels.nodes || 'nodes'}: ${list('nodes', value.nodes)}`)
  for (const key of SELECTOR_KEYS) {
    const ids = value.selector[key]
    if (ids?.length) {
      const kind = labels[key] || key
      lines.push(`${labels.selector || 'selector'} · ${kind}: ${list(key, ids)}`)
    }
  }
  for (const [name, item] of Object.entries(value.vars).sort(([a], [b]) => a.localeCompare(b))) {
    lines.push(`${labels.vars || 'vars'}: ${name} = ${formatValue(item)}`)
  }
  if (!lines.length) lines.push(labels.none || '-')
  return lines
}

export function varsLines(vars) {
  return Object.entries(varsObject(vars))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, value]) => `${name} = ${formatValue(value)}`)
}

/**
 * A whole definition as text: ungrouped hosts, each group (`[name]` then its lines,
 * indented) and the global vars. Used for revision views of inventories and templates.
 */
export function definitionLines(definition, refs, labels = {}) {
  const value = normalizeDefinition(definition)
  const lines = []
  for (const { kind, ids, selector, group, account, required } of value.ranges || []) {
    const names =
      (kind === 'selector'
        ? SELECTOR_KEYS.filter((key) => selector[key])
            .map(
              (key) => (labels[key] || key) + ': ' + refNames(refs, key, selector[key]).join(', ')
            )
            .join(' · ')
        : refNames(refs, kind, ids).join(', ')) + (group ? ' @' + group : '')
    const flag = required ? ' [' + (labels.required || 'required') + ']' : ''
    lines.push(`${labels[kind] || kind}: ${names}${account ? ' → ' + account : ''}${flag}`)
  }
  if (value.assets.length || value.nodes.length) {
    lines.push(`${labels.ungrouped || 'ungrouped'}:`)
    if (value.assets.length) {
      lines.push(
        `  ${labels.assets || 'assets'}: ${refNames(refs, 'assets', value.assets).join(', ')}`
      )
    }
    if (value.nodes.length) {
      lines.push(`  ${labels.nodes || 'nodes'}: ${refNames(refs, 'nodes', value.nodes).join(', ')}`)
    }
  }
  for (const group of value.groups) {
    lines.push(`[${group.name}]`)
    groupLines(group, refs, labels).forEach((line) => lines.push(`  ${line}`))
  }
  const vars = varsLines(value.vars)
  if (vars.length) {
    lines.push(`${labels.globalVars || 'vars'}:`)
    vars.forEach((line) => lines.push(`  ${line}`))
  }
  return lines
}

/**
 * A line diff of two texts as a unified diff body (` `, `-`, `+` lines, no headers),
 * for UnifiedDiff. Small inputs only (revision fields), so a plain LCS table is fine.
 */
export function lineDiff(oldText, newText) {
  const a = oldText ? String(oldText).split('\n') : []
  const b = newText ? String(newText).split('\n') : []
  const rows = a.length + 1
  const cols = b.length + 1
  const table = Array.from({ length: rows }, () => new Array(cols).fill(0))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i][j] =
        a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1])
    }
  }
  const out = []
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push(` ${a[i]}`)
      i++
      j++
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      out.push(`-${a[i++]}`)
    } else {
      out.push(`+${b[j++]}`)
    }
  }
  while (i < a.length) out.push(`-${a[i++]}`)
  while (j < b.length) out.push(`+${b[j++]}`)
  return out.length ? `${out.join('\n')}\n` : ''
}

// Diff fields about targets: `groups.<name>`, `targets.groups.<name>`, `targets.vars`.
export function targetFieldGroup(field) {
  const match = /^(?:targets\.)?groups\.(.+)$/.exec(String(field || ''))
  return match ? match[1] : ''
}

export function isTargetField(field) {
  return Boolean(targetFieldGroup(field)) || field === 'targets.vars' || field === 'targets'
}

// ----------------------------------------------------------------- preview

/**
 * Rows of a preview's groups for display, with the ungrouped hosts first when there
 * are any: `[{ name, hosts, excluded, vars, ungrouped }]`.
 */
export function previewGroupRows(preview) {
  const rows = (Array.isArray(preview?.groups) ? preview.groups : []).map((group) => ({
    name: group.name,
    hosts: group.hosts || 0,
    excluded: group.excluded || 0,
    vars: group.vars || [],
    ungrouped: false
  }))
  if (preview?.ungrouped) {
    const excluded = (preview.excluded || []).filter((item) => !item.groups?.length).length
    rows.unshift({ name: '', hosts: preview.ungrouped, excluded, vars: [], ungrouped: true })
  }
  return rows
}

// Hosts of a preview in one group ('' for the ungrouped ones).
export function previewHostsOf(preview, group) {
  const match = (item) => (group ? (item.groups || []).includes(group) : !item.groups?.length)
  return {
    hosts: (preview?.hosts || []).filter(match),
    excluded: (preview?.excluded || []).filter(match)
  }
}

/**
 * Hosts per group of an execution (`summary.groups`), sorted by name:
 * `[{ name, hosts }]`.
 */
export function executionGroupRows(summary) {
  const groups = summary?.groups && typeof summary.groups === 'object' ? summary.groups : {}
  return Object.entries(groups)
    .map(([name, hosts]) => ({ name, hosts: Number(hosts) || 0 }))
    .sort((x, y) => x.name.localeCompare(y.name))
}

// `@web, @db` for the host limit hint.
export function groupLimitExamples(names, max = 4) {
  const list = (names || []).filter(Boolean).slice(0, max)
  return list.map((name) => `@${name}`).join(', ')
}
