// Git projects of the job center (see the backend's ops.git_sync): playbook projects whose
// files come from a Git repository. Every sync to a new commit publishes a revision, so a
// project revision of a Git project is a commit.
// Kept free of app imports so it can be unit tested with the Node test runner.
import { revisionLabel } from './resourceRevisions.js'

export const PROJECTS_URL = '/api/v1/ops/projects/'
export const GIT_REFS_URL = `${PROJECTS_URL}git-refs/`
// Only credentials of the git kind can authenticate a repository.
export const GIT_CREDENTIALS_URL = '/api/v1/ops/credentials/?kind=git'

export const SOURCE_TYPES = Object.freeze({ builtin: 'builtin', git: 'git' })
export const REF_TYPES = Object.freeze({ branch: 'branch', tag: 'tag', commit: 'commit' })
export const SYNC_STATUSES = Object.freeze({
  never: 'never',
  running: 'running',
  success: 'success',
  failed: 'failed'
})

// Fields only Git projects take; builtin projects reject them.
export const GIT_FIELDS = [
  'git_url',
  'git_ref_type',
  'git_ref',
  'git_credential',
  'sync_before_run'
]
// Read-only state of the last sync.
export const GIT_STATE_FIELDS = [
  'git_commit',
  'last_synced_at',
  'sync_status',
  'sync_error',
  'manifest',
  'git_host_key_fingerprints'
]

const SYNC_STATUS_TAG_TYPES = {
  never: 'info',
  running: 'primary',
  success: 'success',
  failed: 'danger'
}

// The value of a labeled choice (`{ value, label }`) or of a plain value.
export function choiceValue(value) {
  return value && typeof value === 'object' ? value.value : value
}

export function isGitProject(project) {
  return choiceValue(project?.source_type) === SOURCE_TYPES.git
}

export function syncStatus(project) {
  return choiceValue(project?.sync_status) || SYNC_STATUSES.never
}

export function syncStatusTagType(status) {
  return SYNC_STATUS_TAG_TYPES[choiceValue(status)] || 'info'
}

export function syncUrl(id) {
  return `${PROJECTS_URL}${id}/sync/`
}

export function resetHostKeyUrl(id) {
  return `${PROJECTS_URL}${id}/reset-host-key/`
}

export function isFullSha(value) {
  return typeof value === 'string' && /^[0-9a-f]{40}$/i.test(value.trim())
}

// `abc1234` for a commit SHA, '' for nothing.
export function shortSha(sha, length = 7) {
  return typeof sha === 'string' ? sha.trim().slice(0, length) : ''
}

// `label · abc1234` when there is a commit, else the label.
export function withCommit(label, commit) {
  const sha = shortSha(commit)
  if (!sha) return label || ''
  return label ? `${label} · ${sha}` : sha
}

// `v3 · abc1234` for a revision of a Git project, `v3` for other revisions.
export function revisionCommitLabel(revision) {
  return withCommit(revisionLabel(revision), revision?.commit)
}

// Git revisions are described as `<short SHA> <commit title>`: the title alone.
export function changelogTitle(changelog, commit) {
  const text = String(changelog || '').trim()
  const sha = shortSha(commit)
  if (!sha) return text
  const [first, ...rest] = text.split(' ')
  return first && commit.startsWith(first) && first.length >= sha.length ? rest.join(' ') : text
}

// An option for choosing a revision: `v3 · abc1234 · title`, or `v3 · changelog`.
export function revisionOptionLabel(revision) {
  const parts = [revisionCommitLabel(revision)]
  const title = changelogTitle(revision?.changelog, revision?.commit)
  if (title) parts.push(title)
  return parts.filter(Boolean).join(' · ')
}

// Branches or tags the remote listed for a ref type; commits are typed in.
export function refOptions(refs, refType) {
  const type = choiceValue(refType)
  if (type === REF_TYPES.branch) return [...(refs?.branches || [])]
  if (type === REF_TYPES.tag) return [...(refs?.tags || [])]
  return []
}

function idOf(value) {
  if (value && typeof value === 'object') return value.id || value.pk || value.value || null
  return value || null
}

export function repositoryName(url) {
  const path = String(url || '')
    .trim()
    .split(/[?#]/)[0]
    .replace(/\/+$/, '')
  if (!path.includes('/') && !path.includes(':')) return ''
  if (path.includes('://') && !path.split('://')[1].includes('/')) return ''
  return path
    .split(/[/:]/)
    .pop()
    .replace(/\.git$/i, '')
    .slice(0, 128)
}

export function gitRefsPayload(url, credential) {
  const payload = { git_url: String(url || '').trim() }
  const id = idOf(credential)
  if (id) payload.git_credential = id
  return payload
}

/**
 * A project form's value as the API takes it: builtin projects send no Git fields, the
 * source type is only sent on create, the credential is an id or null.
 */
export function projectPayload(value, { update = false, managed = false, auto = false } = {}) {
  const data = { ...value }
  delete data.manifest
  delete data.manual_config
  if (managed || auto) {
    delete data.kind
    delete data.default_entry
    delete data.variable
  }
  const source = choiceValue(data.source_type) || SOURCE_TYPES.builtin
  if (update) delete data.source_type
  else data.source_type = source
  if (source !== SOURCE_TYPES.git) {
    GIT_FIELDS.forEach((field) => delete data[field])
    return data
  }
  data.git_url = String(data.git_url || '').trim()
  data.git_ref = String(data.git_ref || '').trim()
  data.git_ref_type = choiceValue(data.git_ref_type) || REF_TYPES.branch
  data.git_credential = idOf(data.git_credential)
  data.sync_before_run = Boolean(data.sync_before_run)
  return data
}

/**
 * Whether a page waiting for a sync keeps polling. `since` is the `last_synced_at` seen
 * when the sync was requested: the sync task marks the project running only when it
 * starts, so an unchanged time means it has not finished yet.
 */
export function keepPolling(project, { since } = {}) {
  if (!isGitProject(project)) return false
  const status = syncStatus(project)
  if (status === SYNC_STATUSES.running || status === SYNC_STATUSES.never) return true
  return since !== undefined && (project?.last_synced_at || null) === since
}

// `[host]:port ssh-ed25519 SHA256:…` lines of the recorded host keys.
export function fingerprintLines(fingerprints) {
  return (Array.isArray(fingerprints) ? fingerprints : [])
    .map((item) => [item?.host, item?.type, item?.fingerprint].filter(Boolean).join(' '))
    .filter(Boolean)
}
