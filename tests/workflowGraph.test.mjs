import test from 'node:test'
import assert from 'node:assert/strict'
import {
  newDefinition,
  insertNode,
  removeNode,
  layoutGraph,
  buildDiagram
} from '../src/views/tickets/Workflow/graph.js'

function paths(graph, id = 'start', seen = []) {
  assert.ok(!seen.includes(id), 'workflow must remain acyclic')
  const edges = graph.edges.filter((e) => e.source === id)
  if (!edges.length) {
    assert.equal(id, 'end')
    return [[id]]
  }
  return edges.flatMap((e) => paths(graph, e.target, [...seen, id]).map((path) => [id, ...path]))
}
test('inserting a condition preserves two complete exclusive paths', () => {
  const graph = newDefinition()
  const node = insertNode(graph, graph.edges[0], 'condition', 'Production?')
  const branches = graph.edges.filter((e) => e.source === node.id)
  assert.deepEqual(branches.map((e) => e.condition).sort(), [false, true])
  const routes = paths(graph)
  assert.equal(routes.length, 2)
  assert.ok(routes.every((path) => path.includes('approval_1')))
  assert.equal(new Set(layoutGraph(graph).map((n) => `${n.x},${n.y}`)).size, graph.nodes.length)
})
test('additional approval levels remain ordered and can be removed', () => {
  const graph = newDefinition()
  const inserted = insertNode(graph, graph.edges[1], 'approval', 'Security')
  assert.deepEqual(paths(graph), [['start', 'cc_1', inserted.id, 'approval_1', 'end']])
  assert.equal(removeNode(graph, inserted.id), true)
  assert.deepEqual(paths(graph), [['start', 'cc_1', 'approval_1', 'end']])
})
test('default CC precedes approval and can be removed or added again', () => {
  const graph = newDefinition()
  const cc = graph.nodes.find((node) => node.type === 'cc')
  assert.deepEqual(cc.config, { users: [] })
  assert.deepEqual(paths(graph), [['start', cc.id, 'approval_1', 'end']])
  assert.equal(removeNode(graph, cc.id), true)
  assert.deepEqual(paths(graph), [['start', 'approval_1', 'end']])
  const inserted = insertNode(graph, graph.edges[1], 'cc', 'Notify security')
  assert.deepEqual(inserted.config, { users: [] })
  assert.deepEqual(paths(graph), [['start', 'approval_1', inserted.id, 'end']])
  assert.equal(removeNode(graph, inserted.id), true)
  assert.deepEqual(paths(graph), [['start', 'approval_1', 'end']])
})
test('removing the only branch approval cannot collapse both condition outputs', () => {
  const graph = newDefinition()
  const condition = insertNode(graph, graph.edges[0], 'condition', 'Production?')
  const branch = graph.edges.find((e) => e.source === condition.id && e.condition)
  assert.equal(removeNode(graph, branch.target), false)
  assert.equal(paths(graph).length, 2)
})

test('login workflows default every new approval path to system administrators', () => {
  const graph = newDefinition('login_confirm')
  insertNode(graph, graph.edges[1], 'approval', 'Next approval', 'login_confirm')
  insertNode(graph, graph.edges[0], 'condition', 'Branch', 'login_confirm')
  for (const node of graph.nodes.filter((node) => node.type === 'approval')) {
    assert.deepEqual(node.config.approvers, {
      type: 'role',
      value: ['00000000-0000-0000-0000-000000000001']
    })
    assert.equal(node.config.exclude_applicant, true)
  }
  assert.equal(
    newDefinition().nodes.find((node) => node.type === 'approval').config.approvers.type,
    'org_admin'
  )
})

test('condition branches place true left and false right without crossing', () => {
  const definition = {
    nodes: [
      { id: 'start', type: 'start' },
      { id: 'cc', type: 'cc' },
      { id: 'end', type: 'end' },
      { id: 'condition', type: 'condition' },
      { id: 'false_approval', type: 'approval' },
      { id: 'true_approval', type: 'approval' }
    ],
    edges: [
      { source: 'start', target: 'cc', condition: null },
      { source: 'cc', target: 'condition', condition: null },
      { source: 'condition', target: 'true_approval', condition: true },
      { source: 'condition', target: 'false_approval', condition: false },
      { source: 'true_approval', target: 'end', condition: null },
      { source: 'false_approval', target: 'end', condition: null }
    ]
  }
  const diagram = buildDiagram(definition)
  const byId = new Map(diagram.nodes.map((node) => [node.id, node]))
  const trueRoute = diagram.routes.find((route) => route.condition === true)
  const falseRoute = diagram.routes.find((route) => route.condition === false)

  assert.equal(diagram.crossings, 0)
  assert.equal(byId.get('true_approval').y, byId.get('false_approval').y)
  assert.ok(byId.get('true_approval').x < byId.get('false_approval').x)
  assert.ok(trueRoute.points[0].x < falseRoute.points[0].x)
  assert.ok(trueRoute.label.x < falseRoute.label.x)
  assert.equal(trueRoute.label.anchor, 'end')
  assert.equal(falseRoute.label.anchor, 'start')
  assert.equal(
    new Set(diagram.nodes.map((node) => `${node.x},${node.y}`)).size,
    definition.nodes.length
  )
})

test('long branch edges route beside intermediate ranks', () => {
  const definition = {
    nodes: [
      { id: 'start', type: 'start' },
      { id: 'end', type: 'end' },
      { id: 'second_approval', type: 'approval' },
      { id: 'first_approval', type: 'approval' },
      { id: 'condition', type: 'condition' },
      { id: 'cc', type: 'cc' }
    ],
    edges: [
      { source: 'start', target: 'cc', condition: null },
      { source: 'cc', target: 'condition', condition: null },
      { source: 'condition', target: 'first_approval', condition: true },
      { source: 'first_approval', target: 'second_approval', condition: null },
      { source: 'second_approval', target: 'end', condition: null },
      { source: 'condition', target: 'end', condition: false }
    ]
  }
  const diagram = buildDiagram(definition)
  const byId = new Map(diagram.nodes.map((node) => [node.id, node]))
  const falseRoute = diagram.routes.find((route) => route.condition === false)
  const lanePoints = falseRoute.points.slice(1, -1)

  assert.equal(diagram.crossings, 0)
  assert.deepEqual(
    ['condition', 'first_approval', 'second_approval', 'end'].map((id) => byId.get(id).rank),
    [2, 3, 4, 5]
  )
  assert.ok(lanePoints.length > 0)
  for (const point of lanePoints) {
    for (const id of ['first_approval', 'second_approval']) {
      assert.ok(point.x > byId.get(id).x + 200)
    }
  }
  assert.equal(
    new Set(diagram.nodes.map((node) => `${node.x},${node.y}`)).size,
    definition.nodes.length
  )
})

test('nested conditions keep each branch ordered and layered', () => {
  const definition = {
    nodes: [
      { id: 'start', type: 'start' },
      { id: 'end', type: 'end' },
      { id: 'inner_false', type: 'approval' },
      { id: 'inner_condition', type: 'condition' },
      { id: 'outer_false', type: 'approval' },
      { id: 'outer_condition', type: 'condition' },
      { id: 'cc', type: 'cc' },
      { id: 'outer_true', type: 'approval' },
      { id: 'inner_true', type: 'approval' }
    ],
    edges: [
      { source: 'start', target: 'cc', condition: null },
      { source: 'cc', target: 'outer_condition', condition: null },
      { source: 'outer_condition', target: 'outer_true', condition: true },
      { source: 'outer_condition', target: 'outer_false', condition: false },
      { source: 'outer_true', target: 'inner_condition', condition: null },
      { source: 'inner_condition', target: 'inner_true', condition: true },
      { source: 'inner_condition', target: 'inner_false', condition: false },
      { source: 'inner_true', target: 'end', condition: null },
      { source: 'inner_false', target: 'end', condition: null },
      { source: 'outer_false', target: 'end', condition: null }
    ]
  }
  const diagram = buildDiagram(definition)
  const byId = new Map(diagram.nodes.map((node) => [node.id, node]))

  assert.equal(diagram.crossings, 0)
  assert.equal(diagram.routes.length, definition.edges.length)
  assert.ok(byId.get('outer_true').x < byId.get('outer_false').x)
  assert.ok(byId.get('inner_true').x < byId.get('inner_false').x)
  assert.equal(byId.get('outer_condition').rank, 2)
  assert.equal(byId.get('inner_condition').rank, 4)
  assert.equal(byId.get('end').rank, 6)
  assert.equal(
    new Set(diagram.nodes.map((node) => `${node.x},${node.y}`)).size,
    definition.nodes.length
  )
})

test('shared downstream branches choose a crossing-free order', () => {
  const definition = {
    nodes: [
      { id: 'start', type: 'start' },
      { id: 'outer', type: 'condition' },
      { id: 'left', type: 'approval' },
      { id: 'right', type: 'approval' },
      { id: 'inner', type: 'condition' },
      { id: 'merge', type: 'approval' },
      { id: 'end', type: 'end' }
    ],
    edges: [
      { source: 'start', target: 'outer', condition: null },
      { source: 'outer', target: 'left', condition: true },
      { source: 'outer', target: 'right', condition: false },
      { source: 'left', target: 'inner', condition: null },
      { source: 'inner', target: 'merge', condition: true },
      { source: 'inner', target: 'end', condition: false },
      { source: 'right', target: 'merge', condition: null },
      { source: 'merge', target: 'end', condition: null }
    ]
  }
  const diagram = buildDiagram(definition)
  const byId = new Map(diagram.nodes.map((node) => [node.id, node]))

  assert.equal(diagram.crossings, 0)
  assert.ok(byId.get('left').x < byId.get('right').x)
  assert.equal(
    new Set(diagram.nodes.map((node) => `${node.x},${node.y}`)).size,
    definition.nodes.length
  )
})
