// Entry files of versioned projects (see the backend's ops.playbook_entry).
export function entryMode(name) {
  const ext = name?.split('.').pop()?.toLowerCase()
  return { py: 'python', ps1: 'win_shell', sh: 'shell', bash: 'shell' }[ext] || 'yaml'
}
// Kept free of app imports so it can be unit tested with the Node test runner.

export function playbookLayoutUrl(playbookId, revision = 'draft') {
  const url = `/api/v1/ops/projects/${playbookId}/layout/`
  return revision === 'draft' ? url : `${url}?revision=${revision || 'latest'}`
}

// Empty follows the project default. Never replace a saved override when changing
// versions, even when it happens to match the new default or is missing.
export function pickEntry(layout, current = '') {
  const entries = Array.isArray(layout?.entries) ? layout.entries : []
  if (current || layout?.default || layout?.kind === 'script') return current
  return entries[0]?.name || ''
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

// An empty entry follows the project's versioned default.
export function entryDisplay(entry, defaultLabel) {
  return entry || defaultLabel || '-'
}
