import assert from 'node:assert/strict'
import test from 'node:test'
import { jobSourceLabel, jobSourceOf, jobSourceOptions, jobSourcePayload } from '../src/utils/jms/jobSource.js'
import { toSentenceCase } from '../src/utils/common/string.js'

const t = key => key

test('job rows, filter choices and create form agree on commands and project references', () => {
  const rows = [
    { type: 'adhoc', script: null },
    { type: { value: 'adhoc' }, script: { id: 's' } },
    { type: { value: 'playbook' }, project: { id: 'p' } }
  ]
  const options = jobSourceOptions(t)
  assert.deepEqual(options.map(o => o.value), ['inline', 'project'])
  assert.deepEqual(rows.map(jobSourceOf), ['inline', 'project', 'project'])
  assert.deepEqual(rows.map(row => jobSourceLabel(t, row)), [options[0].label, options[1].label, options[1].label])
  assert.equal(toSentenceCase('脚本与 Playbook'), '脚本与 Playbook')
})

// Fields hidden when switching modes can still have values in an edit form.
const edited = {
  name: 'Deploy',
  args: 'uptime',
  chdir: '/tmp',
  script: { pk: 's1' },
  script_revision: 2,
  playbook: { id: 'old' },
  project: { id: 'p1' },
  project_revision: 3,
  playbook_entry: 'deploy.yml'
}

test('a command clears both resource references and their pins', () => {
  const job = jobSourcePayload({ ...edited, execution_source: 'inline' })
  assert.deepEqual(job, {
    name: 'Deploy', type: 'adhoc', args: 'uptime', chdir: '/tmp',
    script: null, script_revision: null, project: null, project_revision: null, playbook_entry: ''
  })
})

test('a script reference retains the selected script revision and clears the previous command', () => {
  const job = jobSourcePayload({ ...edited, project: null, resource: 'script:s1', execution_source: 'project' })
  assert.deepEqual(job, {
    name: 'Deploy', type: 'adhoc', args: '', chdir: '/tmp',
    script: 's1', script_revision: 2, project: null, project_revision: null, playbook_entry: ''
  })
})

test('a Playbook job sends one canonical project, its entry and pin', () => {
  const job = jobSourcePayload({ ...edited, execution_source: 'playbook' })
  assert.deepEqual(job, {
    name: 'Deploy', type: 'playbook', args: '', chdir: '',
    script: null, script_revision: null, project: 'p1', project_revision: 3, playbook_entry: 'deploy.yml'
  })
  assert.equal(edited.script.pk, 's1')
})
