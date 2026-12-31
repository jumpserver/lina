import assert from 'node:assert/strict'
import test from 'node:test'
import {
  entryMode,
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
  assert.equal(pickEntry(layout, 'main.yml'), 'main.yml')
  assert.equal(pickEntry(layout, 'site.yml'), 'site.yml')
  // Missing overrides must be fixed explicitly before saving.
  assert.equal(pickEntry(layout, 'deploy.yml'), 'deploy.yml')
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
  assert.equal(pickEntry(noDefault, 'gone.yml'), 'gone.yml')
  assert.equal(pickEntry({ kind: 'script', entries: [{ name: 'a.py' }, { name: 'b.py' }] }), '')
  assert.equal(pickEntry(null, ''), '')
})

test('options mark the default entry and display empty entries as the project default', () => {
  assert.deepEqual(entryOptions(layout, 'Default'), [
    { value: 'main.yml', name: 'main.yml', label: 'main.yml (Default)', plays: 0 },
    { value: 'ping.yml', name: 'ping.yml', label: 'ping.yml', plays: 1 },
    { value: 'site.yml', name: 'site.yml', label: 'site.yml', plays: 2 }
  ])
  assert.deepEqual(entryOptions(undefined, 'Default'), [])
  assert.equal(entryDisplay('', 'Default'), 'Default')
  assert.equal(entryMode('scripts/a.py'), 'python')
  assert.equal(entryMode('check.ps1'), 'win_shell')
  assert.equal(entryMode('main.sh'), 'shell')
  assert.equal(entryMode('main.yml'), 'yaml')
  assert.equal(entryDisplay('site.yml', 'Default'), 'site.yml')
})
