// Revisions of job center resources: scripts, playbook projects, inventories and job templates
// (see the backend's ops.revisions). Edits change a draft; publishing freezes it as an
// immutable revision that scheduled and normal runs use.
// Kept free of app imports so it can be unit tested with the Node test runner.
import {
  definitionLines,
  groupLines,
  lineDiff,
  refNames,
  targetFieldGroup,
  varsLines
} from './targets.js'

export const RESOURCE_URLS = Object.freeze({
  script: '/api/v1/ops/scripts/',
  project: '/api/v1/ops/projects/',
  inventory: '/api/v1/ops/inventories/',
  jobTemplate: '/api/v1/ops/job-templates/'
})

// The value meaning "the draft" in diff requests.
export const DRAFT = 'draft'

export function resourceUrl(kind, id) {
  const base = RESOURCE_URLS[kind]
  if (!base) throw new Error(`Unknown resource kind: ${kind}`)
  return id ? `${base}${id}/` : base
}

export function revisionsUrl(kind, id) {
  return `${resourceUrl(kind, id)}revisions/`
}

export function revisionUrl(kind, id, version) {
  return `${revisionsUrl(kind, id)}${version}/`
}

export function publishUrl(kind, id) {
  return `${resourceUrl(kind, id)}publish/`
}

export function revertDraftUrl(kind, id) {
  return `${resourceUrl(kind, id)}revert-draft/`
}

// `from` and `to` are version numbers or `draft`; empty values use the backend defaults
// (the latest revision against the draft).
export function diffUrl(kind, id, from, to) {
  const query = new URLSearchParams()
  if (from !== undefined && from !== null && from !== '') query.set('from', String(from))
  if (to !== undefined && to !== null && to !== '') query.set('to', String(to))
  const search = query.toString()
  return `${resourceUrl(kind, id)}diff/${search ? `?${search}` : ''}`
}

// `v3` for a revision (or `{ version }`), '' when there is none.
export function revisionLabel(revision) {
  const version = typeof revision === 'number' ? revision : revision?.version
  return Number.isInteger(version) && version > 0 ? `v${version}` : ''
}

/**
 * Where a resource stands: `never` (no revision published yet), `changed` (the draft
 * differs from the latest revision) or `published`.
 */
export function revisionState(resource) {
  if (!resource?.latest_revision) return 'never'
  return resource.has_unpublished_changes ? 'changed' : 'published'
}

/**
 * Whether a run may try the draft: the user may edit and there is something to try,
 * either unpublished changes of the template or the drafts of the script or project it
 * references (draft runs use those drafts too).
 */
export function canRunDraft(resource, { canEdit = false } = {}) {
  if (!canEdit) return false
  const references = Boolean(resource?.script || resource?.project || resource?.playbook)
  return revisionState(resource) !== 'published' || references
}

/**
 * Options for pinning a referenced revision: '' follows the latest published one,
 * otherwise a version number. `revisions` are the API's revision records.
 */
export function revisionPinOptions(revisions, latestLabel) {
  const list = Array.isArray(revisions) ? revisions : []
  const versions = list
    .map((item) => item?.version)
    .filter((version) => Number.isInteger(version) && version > 0)
    .sort((a, b) => b - a)
  return [
    { value: '', label: latestLabel },
    ...versions.map((version) => ({ value: version, label: `v${version}` }))
  ]
}

// A pinned revision as the API takes it: null follows the latest published one.
export function normalizePin(value) {
  if (value === '' || value === null || value === undefined) return null
  const number = Number(value)
  return Number.isInteger(number) && number > 0 ? number : null
}

// Lines of a unified diff with the kind of each, for colouring.
export function splitUnifiedDiff(text) {
  if (typeof text !== 'string' || !text) return []
  const lines = text.endsWith('\n') ? text.slice(0, -1).split('\n') : text.split('\n')
  return lines.map((line) => {
    let kind = 'context'
    if (line.startsWith('+++') || line.startsWith('---')) kind = 'meta'
    else if (line.startsWith('@@')) kind = 'hunk'
    else if (line.startsWith('+')) kind = 'add'
    else if (line.startsWith('-')) kind = 'del'
    else if (line.startsWith('... (truncated)') || line.startsWith('\\')) kind = 'meta'
    return { text: line, kind }
  })
}

// A field value of a revision as text: JSON for structures, '' for nothing.
export function formatRevisionValue(value) {
  if (value === null || value === undefined || value === '') return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (Array.isArray(value) && value.length === 0) return ''
  if (typeof value === 'object' && Object.keys(value).length === 0) return ''
  return JSON.stringify(value, null, 2)
}

// The parameters field lists definitions; show them by variable name and type.
export function formatParameters(value) {
  if (!Array.isArray(value) || value.length === 0) return ''
  return value
    .map((item) => {
      const name = item?.var_name || item?.name || '?'
      const type = item?.type ? ` (${item.type})` : ''
      const required = item?.required ? ' *' : ''
      const fallback = item?.default_value ? ` = ${item.default_value}` : ''
      return `${name}${type}${required}${fallback}`
    })
    .join('\n')
}

// Binding fields of job template revisions: lists of ids.
export const BINDING_FIELDS = ['variable_sets', 'credentials', 'inventory_credentials']

/**
 * A field value of a revision as text. `names` maps binding fields and `inventories` to
 * known `[{ id, name }]`; their ids show as names, one per line (unknown ids stay ids:
 * deleted, or not visible to the user). Target fields (assets, nodes, groups, vars,
 * inline `targets`) show ids by the names in `names.refs` (the API's `refs`), labelled
 * by `names.targetLabels`; `names.latestLabel` names an unpinned inventory revision.
 */
export function formatFieldValue(field, value, names = {}) {
  if (field === 'parameters') return formatParameters(value)
  if (field === 'schedule' && value) return names?.schedule?.(value) || ''
  if ((BINDING_FIELDS.includes(field) || field === 'inventory') && value) {
    const ids = Array.isArray(value) ? value : [value]
    const list =
      field === 'inventory'
        ? 'inventories'
        : field === 'inventory_credentials'
          ? 'credentials'
          : field
    const known = new Map((names?.[list] || []).map((item) => [String(item.id), item.name]))
    return ids.map((id) => known.get(String(id)) || String(id)).join('\n')
  }
  const refs = names?.refs
  const labels = names?.targetLabels || {}
  if (field === 'account_mode') return labels[value || 'inherit'] || value || 'inherit'
  if (field === 'inventory_revision') {
    if (value === null || value === undefined || value === '') return names?.latestLabel || ''
    return `v${value}`
  }
  if (targetFieldGroup(field)) return value ? groupLines(value, refs, labels).join('\n') : ''
  if (field === 'vars' || field === 'targets.vars') return varsLines(value).join('\n')
  if (['ranges', 'targets.ranges', 'account_overrides'].includes(field) && Array.isArray(value)) {
    return definitionLines({ ranges: value }, refs, labels).join('\n')
  }
  if (field === 'groups' && Array.isArray(value)) {
    return definitionLines({ groups: value }, refs, labels).join('\n')
  }
  if (field === 'targets' && value && typeof value === 'object') {
    return definitionLines(value, refs, labels).join('\n')
  }
  if ((field === 'assets' || field === 'nodes') && Array.isArray(value) && refs) {
    return refNames(refs, field, value).join('\n')
  }
  return formatRevisionValue(value)
}

// The label of a diff field: `labels[field]`, or `labels.group(name)` for target groups.
export function diffFieldLabel(field, labels = {}) {
  if (labels[field]) return labels[field]
  const group = targetFieldGroup(field)
  if (group && typeof labels.group === 'function') return labels.group(group)
  return field
}

/**
 * Field rows of a diff response, with display labels; `labels` maps field names. Target
 * groups and vars diff by line on their readable text, so only the changed var or member
 * shows, by name; other structures keep the server's diff.
 */
export function diffFieldRows(diff, labels = {}, names = {}) {
  const fields = Array.isArray(diff?.fields) ? diff.fields : []
  return fields.map((item) => {
    const from = formatFieldValue(item.field, item.from, names)
    const to = formatFieldValue(item.field, item.to, names)
    const readable =
      targetFieldGroup(item.field) || ['vars', 'targets.vars', 'schedule'].includes(item.field)
    return {
      field: item.field,
      label: diffFieldLabel(item.field, labels),
      from,
      to,
      diff: readable ? lineDiff(from, to) : item.diff || ''
    }
  })
}

// How a diff side is named: `draft`, or a version number.
export function diffSideLabel(side, draftLabel) {
  if (side === DRAFT) return draftLabel
  const version = Number(side)
  return Number.isInteger(version) && version > 0 ? `v${version}` : String(side || '')
}

const EXECUTION_REVISION_KINDS = {
  template_revision: 'jobTemplate',
  script_revision: 'script',
  project_revision: 'project',
  inventory_revision: 'inventory'
}

/**
 * The revisions an execution used, for display: `[{ key, kind, version, resourceId,
 * commit? }]` in the order template, script, project, inventory, skipping missing ones.
 */
export function executionRevisions(execution) {
  return Object.entries(EXECUTION_REVISION_KINDS)
    .map(([key, kind]) => ({
      key,
      kind,
      version: execution?.[key]?.version,
      resourceId: execution?.[key]?.resource_id || '',
      // Revisions of Git projects are commits.
      ...(execution?.[key]?.commit ? { commit: execution[key].commit } : {})
    }))
    .filter((item) => Number.isInteger(item.version) && item.version > 0)
}

function bareName(name) {
  const text = String(name || '')
  return text.startsWith('jms_') ? text.slice(4) : text
}

/**
 * Parameters a job template inherits from its script or project, marking those its own
 * parameters of the same name override (the backend's merge_parameter_definitions).
 */
export function inheritedParameters(definitions, ownNames = []) {
  const own = new Set((ownNames || []).map(bareName))
  return (Array.isArray(definitions) ? definitions : []).map((item) => ({
    ...item,
    overridden: own.has(bareName(item?.var_name))
  }))
}

// Whether a job template form runs a referenced script instead of its own command.
export function usesScript(formValue) {
  return formValue?.type === 'adhoc' && formValue?.execution_source === 'script'
}
