import assert from 'node:assert/strict'
import test from 'node:test'
import {
  changelogTitle,
  choiceValue,
  fingerprintLines,
  gitRefsPayload,
  isFullSha,
  isGitProject,
  keepPolling,
  projectPayload,
  repositoryName,
  refOptions,
  resetHostKeyUrl,
  revisionCommitLabel,
  revisionOptionLabel,
  shortSha,
  syncStatus,
  syncStatusTagType,
  syncUrl,
  withCommit
} from '../src/utils/jms/gitProjects.js'
import { executionRevisions } from '../src/utils/jms/resourceRevisions.js'

const SHA = '6e9f07f2450e7f2d59428ac0e88b3be91f688420'
const git = (extra = {}) => ({ source_type: { value: 'git', label: 'Git' }, ...extra })

test('git projects and their sync state are recognised', () => {
  assert.equal(choiceValue({ value: 'git', label: 'Git' }), 'git')
  assert.equal(choiceValue('builtin'), 'builtin')
  assert.equal(isGitProject(git()), true)
  assert.equal(isGitProject({ source_type: 'git' }), true)
  assert.equal(isGitProject({ source_type: { value: 'builtin' } }), false)
  assert.equal(isGitProject(null), false)
  assert.equal(syncStatus(git({ sync_status: { value: 'failed' } })), 'failed')
  assert.equal(syncStatus(git()), 'never')
  assert.equal(syncStatusTagType('success'), 'success')
  assert.equal(syncStatusTagType({ value: 'failed' }), 'danger')
  assert.equal(syncStatusTagType('unknown'), 'info')
  assert.equal(syncUrl('p1'), '/api/v1/ops/projects/p1/sync/')
  assert.equal(resetHostKeyUrl('p1'), '/api/v1/ops/projects/p1/reset-host-key/')
})

test('commits show as short SHAs beside versions', () => {
  assert.equal(shortSha(SHA), '6e9f07f')
  assert.equal(shortSha(null), '')
  assert.equal(isFullSha(SHA), true)
  assert.equal(isFullSha(SHA.toUpperCase()), true)
  assert.equal(isFullSha('6e9f07f'), false)
  assert.equal(withCommit('v3', SHA), 'v3 · 6e9f07f')
  assert.equal(withCommit('v3', null), 'v3')
  assert.equal(withCommit('', SHA), '6e9f07f')
  assert.equal(revisionCommitLabel({ version: 3, commit: SHA }), 'v3 · 6e9f07f')
  assert.equal(revisionCommitLabel({ version: 2, commit: null }), 'v2')
})

test('revision options name the commit once', () => {
  const changelog = '6e9f07f Add missing readme field'
  assert.equal(changelogTitle(changelog, SHA), 'Add missing readme field')
  assert.equal(changelogTitle('Fix the entry', null), 'Fix the entry')
  // A changelog that does not start with the commit stays as it is.
  assert.equal(changelogTitle('abc1234 something', SHA), 'abc1234 something')
  assert.equal(
    revisionOptionLabel({ version: 1, commit: SHA, changelog }),
    'v1 · 6e9f07f · Add missing readme field'
  )
  assert.equal(
    revisionOptionLabel({ version: 2, commit: SHA, changelog: '6e9f07f' }),
    'v2 · 6e9f07f'
  )
  assert.equal(revisionOptionLabel({ version: 4, changelog: 'Tuned' }), 'v4 · Tuned')
  assert.equal(revisionOptionLabel({ version: 5 }), 'v5')
})

test('refs offer branches or tags by ref type', () => {
  const refs = { branches: ['main', 'dev'], tags: ['v1'] }
  assert.deepEqual(refOptions(refs, 'branch'), ['main', 'dev'])
  assert.deepEqual(refOptions(refs, { value: 'tag' }), ['v1'])
  assert.deepEqual(refOptions(refs, 'commit'), [])
  assert.deepEqual(refOptions(null, 'branch'), [])
})

test('test connection sends the URL and the credential id', () => {
  assert.deepEqual(gitRefsPayload(' https://h/r.git ', null), { git_url: 'https://h/r.git' })
  assert.deepEqual(gitRefsPayload('git@h:r', { id: 'c1', name: 'key' }), {
    git_url: 'git@h:r',
    git_credential: 'c1'
  })
  assert.deepEqual(gitRefsPayload('git@h:r', 'c2'), { git_url: 'git@h:r', git_credential: 'c2' })
})

test('project payloads keep Git fields for Git projects only', () => {
  const form = {
    name: 'p',
    source_type: 'builtin',
    git_url: 'x',
    git_ref: 'main',
    git_ref_type: 'branch',
    git_credential: null,
    sync_before_run: false
  }
  assert.deepEqual(projectPayload(form), { name: 'p', source_type: 'builtin' })
  assert.deepEqual(
    projectPayload({
      ...form,
      source_type: { value: 'git' },
      git_url: ' https://h/r.git ',
      git_ref: ' v1 ',
      git_ref_type: { value: 'tag' },
      git_credential: { id: 'c1', name: 'key' }
    }),
    {
      name: 'p',
      source_type: 'git',
      git_url: 'https://h/r.git',
      git_ref: 'v1',
      git_ref_type: 'tag',
      git_credential: 'c1',
      sync_before_run: false
    }
  )
  // The source type is fixed after creation.
  const update = projectPayload(
    { ...form, source_type: 'git', git_credential: '' },
    { update: true }
  )
  assert.equal('source_type' in update, false)
  assert.equal(update.git_credential, null)
  assert.equal(update.git_url, 'x')
  assert.equal('git_url' in projectPayload({ name: 'p', git_url: 'x' }, { update: true }), false)
})

test('a page waits until the requested sync finished', () => {
  const at = '2026/12/23 22:31:30 +0800'
  assert.equal(keepPolling({ source_type: 'builtin', sync_status: 'running' }), false)
  assert.equal(keepPolling(git({ sync_status: { value: 'running' } })), true)
  assert.equal(keepPolling(git({ sync_status: 'never' })), true)
  assert.equal(keepPolling(git({ sync_status: 'success', last_synced_at: at })), false)
  // Still the previous sync: the requested one has not started.
  assert.equal(
    keepPolling(git({ sync_status: 'success', last_synced_at: at }), { since: at }),
    true
  )
  assert.equal(
    keepPolling(git({ sync_status: 'failed', last_synced_at: 'later' }), { since: at }),
    false
  )
  assert.equal(
    keepPolling(git({ sync_status: 'failed', last_synced_at: null }), { since: null }),
    true
  )
})

test('host keys and execution revisions carry their details', () => {
  assert.deepEqual(
    fingerprintLines([
      { host: '[10.0.0.5]:2222', type: 'ssh-ed25519', fingerprint: 'SHA256:abc' },
      {}
    ]),
    ['[10.0.0.5]:2222 ssh-ed25519 SHA256:abc']
  )
  assert.deepEqual(fingerprintLines(null), [])
  const items = executionRevisions({
    project_revision: { version: 3, resource_id: 'p', commit: SHA },
    script_revision: { version: 1, resource_id: 's', commit: null }
  })
  assert.deepEqual(
    items.map((item) => [item.kind, item.commit]),
    [
      ['script', undefined],
      ['project', SHA]
    ]
  )
})

test('a Git project suggests a local name without credentials or the repository suffix', () => {
  assert.equal(repositoryName('https://example.test/group/demo.git/'), 'demo')
  assert.equal(repositoryName('git@example.test:team/tool.git'), 'tool')
  assert.equal(repositoryName('ssh://git@example.test:2222/team/ops.git'), 'ops')
})

test('Git auto detection and manifest-managed forms omit all manual declarations', () => {
  const form = {
    ...git(), name: 'demo', kind: 'script', default_entry: 'check.py',
    variable: [{ var_name: 'API' }], manual_config: false, manifest: { version: 1 }
  }
  for (const opts of [{ auto: true }, { managed: true, update: true }]) {
    const data = projectPayload(form, opts)
    for (const key of ['manual_config', 'manifest', 'kind', 'default_entry', 'variable']) {
      assert.equal(key in data, false)
    }
    assert.equal(data.name, 'demo')
  }
  const manual = projectPayload({ ...form, manual_config: true, manifest: null })
  assert.equal(manual.kind, 'script')
  assert.equal(manual.default_entry, 'check.py')
  assert.deepEqual(manual.variable, form.variable)
  assert.equal('manual_config' in manual, false)
})
