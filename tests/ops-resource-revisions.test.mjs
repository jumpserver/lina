import assert from 'node:assert/strict'
import test from 'node:test'
import {
  canRunDraft,
  diffFieldRows,
  diffSideLabel,
  diffUrl,
  executionRevisions,
  formatParameters,
  formatRevisionValue,
  inheritedParameters,
  normalizePin,
  publishUrl,
  resourceUrl,
  revertDraftUrl,
  revisionLabel,
  revisionPinOptions,
  revisionState,
  revisionsUrl,
  revisionUrl,
  splitUnifiedDiff,
  usesScript
} from '../src/utils/jms/resourceRevisions.js'

test('resource revision URLs', () => {
  assert.equal(resourceUrl('script', 's1'), '/api/v1/ops/scripts/s1/')
  assert.equal(revisionsUrl('project', 'p1'), '/api/v1/ops/projects/p1/revisions/')
  assert.equal(revisionUrl('jobTemplate', 'j1', 3), '/api/v1/ops/job-templates/j1/revisions/3/')
  assert.equal(publishUrl('script', 's1'), '/api/v1/ops/scripts/s1/publish/')
  assert.equal(revertDraftUrl('script', 's1'), '/api/v1/ops/scripts/s1/revert-draft/')
  assert.throws(() => resourceUrl('nope', 'x'))
})

test('diff URLs leave empty sides to the backend defaults', () => {
  assert.equal(diffUrl('script', 's1'), '/api/v1/ops/scripts/s1/diff/')
  assert.equal(diffUrl('script', 's1', 1, 'draft'), '/api/v1/ops/scripts/s1/diff/?from=1&to=draft')
  assert.equal(diffUrl('project', 'p1', '', 2), '/api/v1/ops/projects/p1/diff/?to=2')
})

test('revision labels and states', () => {
  assert.equal(revisionLabel({ version: 3 }), 'v3')
  assert.equal(revisionLabel(2), 'v2')
  assert.equal(revisionLabel(null), '')
  assert.equal(revisionLabel({ version: 0 }), '')

  assert.equal(revisionState({}), 'never')
  assert.equal(revisionState({ latest_revision: { version: 1 }, has_unpublished_changes: true }), 'changed')
  assert.equal(revisionState({ latest_revision: { version: 1 }, has_unpublished_changes: false }), 'published')
})

test('only editors with unpublished changes may try the draft', () => {
  const changed = { latest_revision: { version: 1 }, has_unpublished_changes: true }
  const published = { latest_revision: { version: 1 }, has_unpublished_changes: false }
  assert.equal(canRunDraft(changed, { canEdit: true }), true)
  assert.equal(canRunDraft(changed, { canEdit: false }), false)
  assert.equal(canRunDraft(published, { canEdit: true }), false)
  assert.equal(canRunDraft({}, { canEdit: true }), true)
  // The drafts of a referenced script or project can be tried too.
  assert.equal(canRunDraft({ ...published, script: { id: 's1' } }, { canEdit: true }), true)
  assert.equal(canRunDraft({ ...published, script: { id: 's1' } }, { canEdit: false }), false)
})

test('pin options follow the latest first, then newest versions', () => {
  const options = revisionPinOptions([{ version: 1 }, { version: 3 }, { version: 2 }, {}], 'Latest')
  assert.deepEqual(options, [
    { value: '', label: 'Latest' },
    { value: 3, label: 'v3' },
    { value: 2, label: 'v2' },
    { value: 1, label: 'v1' }
  ])
  assert.equal(normalizePin(''), null)
  assert.equal(normalizePin(null), null)
  assert.equal(normalizePin('2'), 2)
  assert.equal(normalizePin(0), null)
})

test('unified diffs are split into coloured lines', () => {
  const lines = splitUnifiedDiff(
    '--- 1/a\n+++ draft/a\n@@ -1 +1 @@\n-old\n\\ No newline at end of file\n+new\n same\n... (truncated)\n'
  )
  assert.deepEqual(
    lines.map((line) => line.kind),
    ['meta', 'meta', 'hunk', 'del', 'meta', 'add', 'context', 'meta']
  )
  assert.deepEqual(splitUnifiedDiff(''), [])
})

test('revision values and parameters are shown as text', () => {
  assert.equal(formatRevisionValue(null), '')
  assert.equal(formatRevisionValue([]), '')
  assert.equal(formatRevisionValue({}), '')
  assert.equal(formatRevisionValue(5), '5')
  assert.equal(formatRevisionValue({ forks: 3 }), '{\n  "forks": 3\n}')
  assert.equal(
    formatParameters([
      { var_name: 'path', type: 'text', required: true, default_value: '/' },
      { var_name: 'token', type: 'secret' }
    ]),
    'path (text) * = /\ntoken (secret)'
  )
})

test('diff field rows use labels and format parameters', () => {
  const rows = diffFieldRows(
    {
      fields: [
        { field: 'args', from: 'df -h', to: 'df -i', diff: '-df -h\n+df -i\n' },
        { field: 'parameters', from: [], to: [{ var_name: 'path', type: 'text' }] }
      ]
    },
    { args: 'Args' }
  )
  assert.deepEqual(rows[0], { field: 'args', label: 'Args', from: 'df -h', to: 'df -i', diff: '-df -h\n+df -i\n' })
  assert.deepEqual(rows[1], { field: 'parameters', label: 'parameters', from: '', to: 'path (text)', diff: '' })
})

test('diff sides and execution revisions', () => {
  assert.equal(diffSideLabel('draft', 'Draft'), 'Draft')
  assert.equal(diffSideLabel('4', 'Draft'), 'v4')
  assert.deepEqual(
    executionRevisions({
      template_revision: { id: 'a', version: 2, resource_id: 't1' },
      script_revision: null,
      project_revision: { version: 1 }
    }),
    [
      { key: 'template_revision', kind: 'jobTemplate', version: 2, resourceId: 't1' },
      { key: 'project_revision', kind: 'project', version: 1, resourceId: '' }
    ]
  )
})

test('inherited parameters are marked when the template overrides them', () => {
  const rows = inheritedParameters(
    [{ var_name: 'path' }, { var_name: 'depth' }],
    ['jms_path', 'unit']
  )
  assert.deepEqual(
    rows.map((row) => [row.var_name, row.overridden]),
    [
      ['path', true],
      ['depth', false]
    ]
  )
  assert.deepEqual(inheritedParameters(null), [])
})

test('job forms run a referenced script only for commands set to use one', () => {
  assert.equal(usesScript({ type: 'adhoc', execution_source: 'script' }), true)
  assert.equal(usesScript({ type: 'adhoc', execution_source: 'inline' }), false)
  assert.equal(usesScript({ type: 'playbook', execution_source: 'script' }), false)
})
