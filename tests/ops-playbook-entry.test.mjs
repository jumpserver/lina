import assert from 'node:assert/strict'
import test from 'node:test'
import {
  entryDisplay,
  entryOptions,
  pickEntry,
  playbookLayoutUrl
} from '../src/utils/jms/playbookEntry.js'

const layout = {
  default: 'main.yml',
  entries: [
    { name: 'main.yml', plays: 0, is_default: true },
    { name: 'ping.yml', plays: 1, is_default: false },
    { name: 'site.yml', plays: 2, is_default: false }
  ]
}

test('the layout URL names the playbook', () => {
  assert.equal(playbookLayoutUrl('p1'), '/api/v1/ops/projects/p1/layout/')
  assert.equal(playbookLayoutUrl('p1', 2), '/api/v1/ops/projects/p1/layout/?revision=2')
  assert.equal(playbookLayoutUrl('p1', null), '/api/v1/ops/projects/p1/layout/?revision=latest')
})

test('the default entry is held as empty so jobs keep running main.yml', () => {
  assert.equal(pickEntry(layout, ''), '')
  assert.equal(pickEntry(layout, 'main.yml'), '')
  assert.equal(pickEntry(layout, 'site.yml'), 'site.yml')
  // An entry the newly chosen project lacks falls back to its default.
  assert.equal(pickEntry(layout, 'deploy.yml'), '')
})

test('projects without main.yml start on their first playbook', () => {
  const noDefault = {
    default: '',
    entries: [
      { name: 'a.yml', plays: 1 },
      { name: 'b.yml', plays: 1 }
    ]
  }
  assert.equal(pickEntry(noDefault, ''), 'a.yml')
  assert.equal(pickEntry(noDefault, 'b.yml'), 'b.yml')
  assert.equal(pickEntry(noDefault, 'gone.yml'), 'a.yml')
  assert.equal(pickEntry(null, ''), '')
})

test('options mark the default entry and display empty entries as main.yml', () => {
  assert.deepEqual(entryOptions(layout, 'Default'), [
    { value: 'main.yml', name: 'main.yml', label: 'main.yml (Default)', plays: 0 },
    { value: 'ping.yml', name: 'ping.yml', label: 'ping.yml', plays: 1 },
    { value: 'site.yml', name: 'site.yml', label: 'site.yml', plays: 2 }
  ])
  assert.deepEqual(entryOptions(undefined, 'Default'), [])
  assert.equal(entryDisplay('', 'Default'), 'main.yml (Default)')
  assert.equal(entryDisplay('site.yml', 'Default'), 'site.yml')
})
