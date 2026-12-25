// Entry files of playbook projects (see the backend's ops.playbook_entry).
// Kept free of app imports so it can be unit tested with the Node test runner.

export function playbookLayoutUrl(playbookId, revision = 'draft') {
  const url = `/api/v1/ops/projects/${playbookId}/layout/`
  return revision === 'draft' ? url : `${url}?revision=${revision || 'latest'}`
}

/**
 * The entry a job form should hold once the playbook's entries are known. The project's
 * default (`main.yml`) is held as '' so the backend keeps running it as jobs did before
 * entries existed; another entry is kept while the project still has it, else the
 * default is used, or the first entry when the project has no default.
 */
export function pickEntry(layout, current = '') {
  const entries = Array.isArray(layout?.entries) ? layout.entries : []
  const names = entries.map((item) => item.name)
  const fallback = layout?.default ? '' : names[0] || ''
  if (!current || current === layout?.default) return fallback
  return names.includes(current) ? current : fallback
}

// Select options for the entries; `defaultLabel` marks the project's default entry.
// Options are keyed by file name; the select maps the default to '' when it emits.
export function entryOptions(layout, defaultLabel) {
  const entries = Array.isArray(layout?.entries) ? layout.entries : []
  return entries.map((item) => ({
    value: item.name,
    name: item.name,
    label: item.is_default && defaultLabel ? `${item.name} (${defaultLabel})` : item.name,
    plays: item.plays || 0
  }))
}

// How an entry is shown on details: empty means the project's default `main.yml`.
export function entryDisplay(entry, defaultLabel) {
  return entry || `main.yml${defaultLabel ? ` (${defaultLabel})` : ''}`
}
