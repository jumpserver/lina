import assert from 'node:assert/strict'
import test from 'node:test'
import {
  definitionErrors,
  definitionLines,
  definitionSummary,
  emptyDefinition,
  executionGroupRows,
  groupErrors,
  groupLimitExamples,
  groupLines,
  groupNameError,
  groupNames,
  isEmptyDefinition,
  invalidRanges,
  lineDiff,
  mergeRefs,
  normalizeDefinition,
  previewGroupRows,
  previewHostsOf,
  refName,
  serverErrorsByPath,
  targetFieldGroup,
  templateTargetMode,
  templateTargets,
  templateTargetsPayload,
  varsObject,
  varsRows
} from '../src/utils/jms/targets.js'
import {
  diffFieldLabel,
  diffFieldRows,
  executionRevisions,
  formatFieldValue,
  resourceUrl
} from '../src/utils/jms/resourceRevisions.js'

const A1 = '11111111-1111-1111-1111-111111111111'
const A2 = '22222222-2222-2222-2222-222222222222'
const L1 = '33333333-3333-3333-3333-333333333333'
const refs = {
  assets: {
    [A1]: { id: A1, name: 'web-1', address: '10.0.0.1' },
    [A2]: { id: A2, name: 'db-1', address: 'db-1' }
  },
  labels: { [L1]: { id: L1, name: 'env:prod' } }
}

test('definitions normalize to the API shape', () => {
  assert.deepEqual(normalizeDefinition(null), emptyDefinition())
  const value = normalizeDefinition({
    assets: [{ id: A1 }, A1, A2],
    groups: [
      {
        name: ' web ',
        assets: [{ pk: A2 }],
        selector: { labels: [L1], platforms: ['3', 3], nodes: [] },
        vars: [{ name: 'port', value: 80 }]
      }
    ],
    vars: { region: 'cn' }
  })
  assert.deepEqual(value.assets, [A1, A2])
  assert.deepEqual(value.groups[0], {
    name: 'web',
    assets: [A2],
    nodes: [],
    selector: { labels: [L1], platforms: [3] },
    vars: { port: 80 }
  })
  assert.deepEqual(value.vars, { region: 'cn' })
  assert.equal(isEmptyDefinition({ groups: [] }), true)
  assert.equal(isEmptyDefinition({ vars: { a: 1 } }), false)
})

test('vars convert between objects and rows', () => {
  assert.deepEqual(varsRows({ a: '1', b: 2 }), [
    { name: 'a', value: '1' },
    { name: 'b', value: 2 }
  ])
  assert.deepEqual(varsObject([{ name: ' a ', value: 'x' }, { name: '', value: 'y' }]), { a: 'x' })
})

test('group names are checked like the server', () => {
  assert.equal(groupNameError(''), 'required')
  assert.equal(groupNameError('web-servers'), 'format')
  assert.equal(groupNameError('1web'), 'format')
  assert.equal(groupNameError('All'), 'reserved')
  assert.equal(groupNameError('ungrouped'), 'reserved')
  assert.equal(groupNameError('web', ['web']), 'duplicate')
  assert.equal(groupNameError('_web_2'), '')
  const errors = definitionErrors({
    groups: [{ name: 'web' }, { name: 'web', vars: { ansible_host: 'x' } }],
    vars: { jms_job_id: 'x' }
  })
  assert.equal(errors['groups.1.name'], 'duplicate')
  assert.deepEqual(errors['groups.1.vars'], { 0: 'ansible' })
  assert.deepEqual(errors.vars, { 0: 'reserved' })
  assert.equal(errors['groups.0.name'], undefined)
})

test('server errors map to groups and fields', () => {
  const byPath = serverErrorsByPath({
    'groups.0.name': ['all is a group of Ansible'],
    'groups.1.vars': { ansible_x: 'Names cannot start with ansible_' },
    targets: ['Assets not found: x']
  })
  assert.equal(byPath['groups.0.name'], 'all is a group of Ansible')
  assert.deepEqual(byPath['groups.1.vars'], { ansible_x: 'Names cannot start with ansible_' })
  assert.equal(byPath[''], 'Assets not found: x')
  assert.deepEqual(groupErrors(byPath, 0), { name: 'all is a group of Ansible' })
  assert.deepEqual(groupErrors(byPath, 1), {
    vars: { ansible_x: 'Names cannot start with ansible_' }
  })
  assert.deepEqual(serverErrorsByPath('Invalid targets'), { '': 'Invalid targets' })
  assert.deepEqual(serverErrorsByPath(null), {})
})

test('template target payloads switch between an inventory and inline targets', () => {
  assert.deepEqual(
    templateTargetsPayload({ mode: 'inventory', inventory: { id: 'inv' }, inventoryRevision: '2' }),
    { inventory: 'inv', inventory_revision: 2, targets: {} }
  )
  assert.deepEqual(
    templateTargetsPayload({ mode: 'inventory', inventory: 'inv', inventoryRevision: '' }),
    { inventory: 'inv', inventory_revision: null, targets: {} }
  )
  const inline = templateTargetsPayload({
    mode: 'inline',
    inventory: 'inv',
    targets: { assets: [A1], groups: [{ name: 'db', assets: [A2] }] }
  })
  assert.equal(inline.inventory, null)
  assert.equal(inline.inventory_revision, null)
  assert.deepEqual(inline.targets.assets, [A1])
  assert.equal(inline.targets.groups[0].name, 'db')
  assert.equal(templateTargetMode({ inventory: { id: 'inv', name: 'x' } }), 'inventory')
  assert.equal(templateTargetMode({ inventory: null }), 'inline')
  assert.deepEqual(templateTargets({ assets: [{ id: A1 }], nodes: [] }).assets, [A1])
  assert.deepEqual(templateTargets({ targets: { groups: [{ name: 'x' }] } }).groups[0].name, 'x')
})

test('summaries, names and readable lines', () => {
  const definition = {
    assets: [A1],
    groups: [
      { name: 'web', assets: [A1], selector: { labels: [L1] }, vars: { b: 2, a: '1' } },
      { name: 'db', assets: [A2] }
    ],
    vars: { region: 'cn' }
  }
  assert.deepEqual(definitionSummary(definition), {
    assets: 2,
    nodes: 0,
    groups: 2,
    selectors: 1,
    vars: 3
  })
  assert.deepEqual(groupNames(definition), ['web', 'db'])
  assert.equal(refName(refs, 'assets', A1), 'web-1(10.0.0.1)')
  assert.equal(refName(refs, 'assets', A2), 'db-1')
  assert.equal(refName(refs, 'nodes', A2), '22222222…')
  const labels = { assets: 'Assets', selector: 'Selector', labels: 'Tags', vars: 'Var', none: '-' }
  assert.deepEqual(groupLines(definition.groups[0], refs, labels), [
    'Assets: web-1(10.0.0.1)',
    'Selector · Tags: env:prod',
    'Var: a = 1',
    'Var: b = 2'
  ])
  assert.deepEqual(groupLines({ name: 'empty' }, refs, labels), ['-'])
  const lines = definitionLines(definition, refs, { ...labels, ungrouped: 'Ungrouped', globalVars: 'Vars' })
  assert.deepEqual(lines.slice(0, 3), ['Ungrouped:', '  Assets: web-1(10.0.0.1)', '[web]'])
  assert.deepEqual(lines.slice(-2), ['Vars:', '  region = cn'])
  assert.deepEqual(mergeRefs(refs, { nodes: { n: { name: 'N' } } }).nodes, { n: { name: 'N' } })
})

test('line diffs show only what changed', () => {
  assert.equal(lineDiff('a\nb\nc', 'a\nB\nc'), ' a\n-b\n+B\n c\n')
  assert.equal(lineDiff('', 'x'), '+x\n')
  assert.equal(lineDiff('x', ''), '-x\n')
  assert.equal(lineDiff('', ''), '')
})

test('revision diffs of target groups are readable, by name', () => {
  assert.equal(targetFieldGroup('groups.web'), 'web')
  assert.equal(targetFieldGroup('targets.groups.db'), 'db')
  assert.equal(targetFieldGroup('targets.vars'), '')
  const names = {
    refs,
    targetLabels: { assets: 'Assets', vars: 'Var' },
    inventories: [{ id: 'inv', name: 'Prod' }],
    latestLabel: 'Latest'
  }
  const rows = diffFieldRows(
    {
      fields: [
        {
          field: 'groups.db',
          from: { name: 'db', assets: [A2], vars: { port: '5432' } },
          to: { name: 'db', assets: [A2], vars: { port: '5433' } },
          diff: '--- json'
        },
        { field: 'groups.cache', from: null, to: { name: 'cache', assets: [A1] } },
        { field: 'inventory', from: null, to: 'inv' },
        { field: 'inventory_revision', from: 2, to: null }
      ]
    },
    { inventory: 'Inventory', group: (name) => `Group @${name}` },
    names
  )
  assert.equal(rows[0].label, 'Group @db')
  assert.equal(rows[0].diff, ' Assets: db-1\n-Var: port = 5432\n+Var: port = 5433\n')
  assert.equal(rows[1].diff, '+Assets: web-1(10.0.0.1)\n')
  assert.equal(rows[2].to, 'Prod')
  assert.equal(rows[3].from, 'v2')
  assert.equal(rows[3].to, 'Latest')
  assert.equal(diffFieldLabel('targets.vars', { 'targets.vars': 'Target vars' }), 'Target vars')
  assert.equal(formatFieldValue('assets', [A1, A2], { refs }), 'web-1(10.0.0.1)\ndb-1')
  assert.equal(formatFieldValue('assets', [A1]), JSON.stringify([A1], null, 2))
  assert.equal(formatFieldValue('targets.vars', { b: 1, a: 'x' }), 'a = x\nb = 1')
})

test('inventories are revisioned resources', () => {
  assert.equal(resourceUrl('inventory', 'x'), '/api/v1/ops/inventories/x/')
  const items = executionRevisions({
    template_revision: { version: 6, code_version: 3, resource_id: 't' },
    inventory_revision: { version: 2, resource_id: 'i' }
  })
  assert.deepEqual(
    items.map((item) => [item.kind, item.version, item.resourceId]),
    [
      ['jobTemplate', 3, 't'],
      ['inventory', 2, 'i']
    ]
  )
})

test('previews and executions group their hosts', () => {
  const preview = {
    ungrouped: 1,
    groups: [{ name: 'web', hosts: 1, excluded: 1, vars: ['jms_port'] }],
    hosts: [
      { name: 'a', asset_id: '1', groups: [] },
      { name: 'b', asset_id: '2', groups: ['web'] }
    ],
    excluded: [{ name: 'c', asset_id: '3', groups: ['web'], error: 'not in pool' }]
  }
  const rows = previewGroupRows(preview)
  assert.deepEqual(
    rows.map((row) => [row.name, row.hosts, row.excluded, row.ungrouped]),
    [
      ['', 1, 0, true],
      ['web', 1, 1, false]
    ]
  )
  assert.deepEqual(previewHostsOf(preview, '').hosts.map((h) => h.name), ['a'])
  assert.deepEqual(previewHostsOf(preview, 'web').excluded.map((h) => h.error), ['not in pool'])
  assert.deepEqual(executionGroupRows({ groups: { web: 2, db: 1 } }), [
    { name: 'db', hosts: 1 },
    { name: 'web', hosts: 2 }
  ])
  assert.deepEqual(executionGroupRows({}), [])
  assert.equal(groupLimitExamples(['web', 'db', 'cache'], 2), '@web, @db')
})

test('asset ranges preserve precedence and usernames across edits and revision views', () => {
  const ranges = [
    {kind:'labels', ids:[{id:L1}],account:' ops '},
    {kind:'assets', ids:[A1,A1],account:'deploy'},
    {kind:'nodes', ids:[A2]}
  ]
  const targets = normalizeDefinition({ ranges, assets: [A1] })
  assert.deepEqual(targets.ranges, [
    {kind:'labels', ids:[L1], account:'ops'},
    {kind:'assets', ids:[A1], account:'deploy'},
    {kind:'nodes', ids:[A2],account:''}
  ])
  assert.equal(isEmptyDefinition({ranges}),false)
  assert.deepEqual(definitionSummary(targets),{assets:1,nodes:1,groups:0,selectors:1,vars:0})
  assert.deepEqual(templateTargetsPayload({mode:'inline',targets}).targets,targets)
  assert.equal(formatFieldValue('targets.ranges',ranges,{refs}).split('\n')[0], 'labels: env:prod → ops')
  assert.equal(invalidRanges(ranges),false)
  assert.equal(invalidRanges(ranges,true),true)
  assert.equal(invalidRanges([{kind:'assets',ids:[A1],account:'root,ops'}]),true)
  assert.ok(definitionErrors({ranges:[{kind:'nodes',ids:[]}]}).ranges)
  assert.deepEqual(normalizeDefinition({ranges:[]}),emptyDefinition())
})
