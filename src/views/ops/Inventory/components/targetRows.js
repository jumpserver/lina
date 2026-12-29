import {
  MAX_GROUPS,
  emptyDefinition,
  emptyGroup,
  idOf,
  idList,
  normalizeDefinition,
  normalizeRanges,
  varsObject,
  varsRows
} from '../../../../utils/jms/targets.js'
import { variableRowErrors } from '../../../../utils/jms/credentials.js'

let seq = 0
export function newTarget(row = {}) {
  return { key: ++seq, kind: 'assets', ids: [], selector: {}, account: '', group: '', ...row }
}

// Keep the original storage of legacy rows until they need a per-row account or group.
// This avoids creating a revision when the user only opened an existing inventory.
export function targetState(value, inventory) {
  const definition = normalizeDefinition(value)
  const rows = []
  function legacyRows(source, group = '') {
    for (const kind of ['assets', 'nodes']) {
      if (source[kind].length) {
        rows.push(newTarget({ kind, ids: source[kind], group, legacy: kind }))
      }
    }
    if (Object.keys(source.selector || {}).length) {
      rows.push(
        newTarget({ kind: 'selector', selector: source.selector, group, legacy: 'selector' })
      )
    }
  }
  legacyRows(definition)
  for (const range of definition.ranges || []) rows.push(newTarget(range))
  for (const group of definition.groups) {
    legacyRows(group, group.name)
    const members = rows.filter((row) => row.group === group.name)
    if (!members.length) {
      const empty = newTarget({ group: group.name, emptyGroup: true })
      rows.push(empty)
      members.push(empty)
    }
    const variables = varsRows(group.vars)
    for (const row of members) row.variables = variables
  }
  return {
    rows: inventory ? inventoryRows(rows) : rows,
    grouped: rows.some((row) => row.group),
    varRows: varsRows(definition.vars)
  }
}

// Older inventories can reference one asset directly, in several ranges and in
// multiple Playbook groups. Keep the first explicit username and every membership.
function inventoryRows(rows) {
  const result = []
  const assets = new Map()
  for (const row of rows) {
    if (row.kind !== 'assets' || !row.ids.length) {
      result.push(row)
      continue
    }
    for (const id of row.ids) {
      const current = assets.get(id)
      if (!current) {
        const asset = { ...row, key: ++seq, ids: [id], batch: row.key, extraGroups: [] }
        assets.set(id, asset)
        result.push(asset)
        continue
      }
      if (!current.account) current.account = row.account
      if (row.required) current.required = true
      if (!row.group || row.group === current.group) continue
      if (!current.group) {
        current.group = row.group
        current.variables = row.variables
      } else if (!current.extraGroups.some((item) => item.group === row.group)) {
        current.extraGroups.push({ group: row.group, variables: row.variables })
      }
    }
  }
  return result
}

export function appendAssets(rows, ids, resources = []) {
  const existing = new Set(rows.filter((row) => row.kind === 'assets').flatMap((row) => row.ids))
  const names = new Map(resources.map((item) => [idOf(item), item]))
  const additions = idList(ids)
    .filter((id) => !existing.has(id))
    .map((id) => {
      const item = names.get(id)
      return newTarget({
        ids: [id],
        assetName: item?.name,
        address: item?.address,
        account: item?.account || ''
      })
    })
  return additions.length ? [...rows, ...additions] : rows
}

function memberships(rows) {
  return rows.flatMap((row) => (row.extraGroups?.length ? [row, ...row.extraGroups] : row))
}

// Rows from one group share a variable list. A rename carries that list along.
// When merging groups, retain both lists until the user resolves any duplicate names.
function groupVariables(rows) {
  const lists = new Map()
  for (const row of memberships(rows)) {
    const name = row.group.trim()
    if (!name || !row.variables?.length) continue
    if (!lists.has(name)) lists.set(name, new Set())
    lists.get(name).add(row.variables)
  }
  return new Map(
    [...lists].map(([name, values]) => [
      name,
      values.size === 1 ? [...values][0] : [...values].flat()
    ])
  )
}

export function setGroupVariables(rows, name, variables) {
  for (const row of memberships(rows)) {
    if (row.group.trim() === name) row.variables = variables
  }
}

export function updateTargetRows(state, rows) {
  const before = state.rows
  // Keep the variables if another row still belongs to a removed group.
  if (rows.length < before.length) {
    const retained = new Set(rows.map((row) => row.key))
    const removed = before.filter((row) => !retained.has(row.key))
    const variables = groupVariables(before)
    for (const member of memberships(removed)) {
      const name = member.group.trim()
      if (name) setGroupVariables(rows, name, variables.get(name))
    }
  } else {
    const previous = new Map(before.map((row) => [row.key, row]))
    for (const row of rows) {
      if (!row.variables?.length || previous.get(row.key)?.group === row.group) continue
      if (memberships(rows).some((item) => item !== row && item.variables === row.variables)) {
        delete row.variables
      }
    }
  }
  state.rows = rows
}

function formVariables(rows) {
  // Preserve conflicting entries for field validation instead of overwriting one.
  return Object.keys(variableRowErrors(rows)).length ? rows : varsObject(rows)
}

export function targetDefinition(state) {
  const value = emptyDefinition()
  const groups = new Map()
  const variables = groupVariables(state.rows)
  const ranges = []
  const paths = []
  function ensureGroup(name) {
    if (!groups.has(name)) {
      groups.set(name, { ...emptyGroup(name), vars: formVariables(variables.get(name)) })
    }
    return groups.get(name)
  }
  // Each saved multi-asset range shares the server limit with dynamic rules.
  // Reserve those rules first, then store any excess batches as individual assets.
  let batchSlots = MAX_GROUPS - state.rows.filter((row) => row.kind !== 'assets').length
  let previousBatch
  for (const row of state.rows) {
    const { kind, ids, selector, account, required } = row
    const name = state.grouped ? row.group.trim() : ''
    const group = name ? ensureGroup(name) : null
    if (state.grouped) {
      for (const extra of row.extraGroups || []) {
        if (extra.group !== name) ensureGroup(extra.group).assets.push(...ids)
      }
    }
    const hasTarget =
      kind === 'selector' ? Object.values(selector).some((list) => list.length) : ids.length
    if (!hasTarget && !account && (!name || row.emptyGroup)) {
      paths.push('')
      continue
    }
    if (
      row.legacy === kind &&
      !required &&
      !account &&
      hasTarget &&
      (group || kind !== 'selector')
    ) {
      const target = group || value
      if (kind !== 'selector') {
        target[kind].push(...ids)
        paths.push(name ? 'groups.' + Array.from(groups.keys()).indexOf(name) + '.' + kind : kind)
        continue
      }
      if (!Object.keys(group.selector).length) {
        group.selector = selector
        paths.push('groups.' + Array.from(groups.keys()).indexOf(name) + '.selector')
        continue
      }
    }
    // Reassemble a saved batch only while the username and group still match.
    const last = ranges.at(-1)
    if (
      row.batch &&
      row.batch === previousBatch &&
      !!last.required === !!required &&
      last.account === account &&
      last.group === name &&
      (last.ids.length > 1 || batchSlots > 0)
    ) {
      if (last.ids.length === 1) batchSlots--
      last.ids.push(...ids)
      paths.push('ranges.' + (ranges.length - 1))
      continue
    }
    previousBatch = row.batch
    paths.push('ranges.' + ranges.length)
    ranges.push({ kind, ids: ids.slice(), selector, account, required, group: name })
  }
  value.groups = [...groups.values()]
  if (ranges.length) value.ranges = normalizeRanges(ranges)
  value.vars = formVariables(state.varRows)
  return { value, paths, variables }
}

export function groupSuggestion(label) {
  const leaf = String(label || '')
    .split(/[:/\\]/)
    .pop()
    .trim()
  const name = leaf
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
  if (!name) return ''
  return (/^\d|^(all|ungrouped)$/i.test(name) ? 'group_' + name : name).slice(0, 64)
}
