import assert from 'node:assert/strict'
import test from 'node:test'
import {
  cleanRunOptions,
  describeRunOptions,
  invalidTags,
  isDryRun,
  packRunOptions,
  unpackRunOptions
} from '../src/utils/jms/runOptions.js'

test('run options keep only what applies to the job type', () => {
  const options = {
    forks: '10',
    check: true,
    diff: false,
    tags: ['deploy', 'deploy', ' '],
    skip_tags: [],
    limit: 'web-*, db-1',
    verbosity: 0
  }
  assert.deepEqual(cleanRunOptions(options, 'playbook'), {
    forks: 10,
    check: true,
    tags: ['deploy'],
    limit: ['web-*', 'db-1']
  })
  assert.deepEqual(cleanRunOptions(options, 'adhoc'), {
    forks: 10,
    check: true,
    limit: ['web-*', 'db-1']
  })
  assert.deepEqual(cleanRunOptions(options, 'upload_file'), {})
  assert.deepEqual(cleanRunOptions({ forks: 1000, verbosity: 9 }, 'adhoc'), {
    forks: 100,
    verbosity: 4
  })
})

test('job form values round-trip through run options', () => {
  const stored = { forks: 5, diff: true, tags: ['a'], limit: ['web-1'], verbosity: 2 }
  const values = { name: 'job', ...unpackRunOptions(stored) }
  assert.equal(values.run_check, false)
  assert.deepEqual(values.run_skip_tags, [])
  const packed = packRunOptions(values, 'playbook')
  assert.deepEqual(packed, stored)
  assert.deepEqual(values, { name: 'job' })
})

test('invalid tags are reported', () => {
  assert.deepEqual(invalidTags(['deploy', 'a,b', 'web 1', '部署']), ['a,b', 'web 1'])
  assert.deepEqual(invalidTags(['deploy', '$(id)', '部署_1']), ['$(id)'])
})

test('execution details describe the options used', () => {
  const options = { check: true, forks: 3, limit: ['web-1', 'web-2'], verbosity: 3 }
  assert.deepEqual(describeRunOptions(options), [
    { key: 'check', value: true },
    { key: 'forks', value: 3 },
    { key: 'limit', value: 'web-1, web-2' },
    { key: 'verbosity', value: '-vvv' }
  ])
  assert.equal(isDryRun({ run_options: options }), true)
  assert.equal(isDryRun({ run_options: {} }), false)
  assert.deepEqual(describeRunOptions(null), [])
})

test('job types from the API are accepted', () => {
  const playbook = { value: 'playbook', label: 'Playbook' }
  assert.deepEqual(cleanRunOptions({ check: true, tags: ['deploy'] }, playbook), {
    check: true,
    tags: ['deploy']
  })
  assert.deepEqual(cleanRunOptions({ tags: ['deploy'], forks: 2 }, { value: 'adhoc' }), { forks: 2 })
  assert.deepEqual(cleanRunOptions({ check: true }, { value: 'upload_file' }), {})
})
