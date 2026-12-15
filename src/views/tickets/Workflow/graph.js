export const conditionFieldLabels = {
  'asset.labels.env': 'WFFieldAssetEnvironment',
  'asset.platform.type': 'WFFieldAssetPlatformType',
  'asset.platform.category': 'WFFieldAssetPlatformCategory',
  'asset.owner.id': 'WFFieldAssetOwnerId',
  'account.username': 'WFFieldAccountUsername',
  duration: 'WFFieldDuration',
  'request.command': 'ApplyRunCommand',
  'request.ip': 'WFFieldRequestIP',
  'applicant.username': 'WFFieldApplicantUsername',
  actions: 'Actions'
}

export const nodeLabels = {
  start: 'WFStart',
  approval: 'WFApproval',
  condition: 'WFCondition',
  cc: 'WFCC',
  end: 'WFEnd'
}
export const stateLabels = {
  pending: 'Pending',
  running: 'WFRunning',
  approved: 'Approved',
  rejected: 'Rejected',
  cancelled: 'WFCancelled',
  expired: 'WFExpired',
  error: 'WFError',
  skipped: 'WFSkipped',
  not_started: 'WFNotStarted',
  branch_pending: 'WFBranchPending',
  transferred: 'WFTransferred'
}
export const eventLabels = {
  'resources.adjusted': 'TicketAdjustRequest',
  'workflow.started': 'WFStarted',
  'node.entered': 'WFNodeEntered',
  'node.completed': 'WFNodeCompleted',
  'approval.created': 'WFTaskCreated',
  'approval.approved': 'WFTaskApproved',
  'approval.rejected': 'WFTaskRejected',
  'approval.transferred': 'WFTransferred',
  'approval.added': 'WFAdded',
  'approval.cancelled': 'WFCancelled',
  'approval.expired': 'WFExpired',
  'approval.timed_out': 'WFExpired',
  'condition.evaluated': 'WFConditionEvaluated',
  'cc.added': 'WFCCAdded',
  'workflow.completed': 'WFCompleted',
  'workflow.cancelled': 'WFCancelled',
  'workflow.expired': 'WFExpired',
  'workflow.error': 'WFError',
  'action.submitted': 'WFActionSubmitted',
  'transfer.submitted': 'TicketTransferState_queued',
  'transfer.started': 'TicketTransferState_running',
  'transfer.finished': 'TicketTransferFinished',
  'transfer.downloaded': 'TicketTransferDownloaded',
  'action.executed': 'WFActionExecuted',
  'secret.viewed': 'ViewSecret',
  'replay.downloaded': 'DownloadReplay',
  'workflow.migrated': 'WFMigrated'
}
export const newApproval = (ticketType) => ({
  approvers:
    ticketType === 'login_confirm'
      ? { type: 'role', value: ['00000000-0000-0000-0000-000000000001'] }
      : { type: 'org_admin' },
  strategy: 'any',
  allow_transfer: true,
  allow_add_approver: true,
  exclude_applicant: true,
  timeout: 86400,
  timeout_action: 'expire'
})
export const newCondition = () => ({ field: 'asset.labels.env', operator: 'eq', value: 'prod' })
export function newDefinition(ticketType) {
  return {
    nodes: [
      { id: 'start', type: 'start', name: '' },
      { id: 'cc_1', type: 'cc', name: '', config: { users: [] } },
      { id: 'approval_1', type: 'approval', name: '', config: newApproval(ticketType) },
      { id: 'end', type: 'end', name: '' }
    ],
    edges: [
      { source: 'start', target: 'cc_1', condition: null },
      { source: 'cc_1', target: 'approval_1', condition: null },
      { source: 'approval_1', target: 'end', condition: null }
    ]
  }
}
const NODE_WIDTH = 200
const NODE_HEIGHT = 78
const NODE_GAP = 50
const LANE_GAP = 40
const LANE_SPACING = 60
const RANK_STEP = 125
const BRANCH_PORT = 32
const CANVAS_MIN_WIDTH = 480
const CANVAS_MIN_HEIGHT = 500
const CANVAS_PADDING = 80
const TOP_MARGIN = 30

function round(value) {
  return Math.round(value * 10) / 10
}

function minDistance(a, b) {
  if (a.kind === 'real' && b.kind === 'real') return NODE_WIDTH + NODE_GAP
  if (a.kind === 'dummy' && b.kind === 'dummy') return LANE_SPACING
  return NODE_WIDTH / 2 + LANE_GAP
}

function assignRanks(nodes, edges, outgoing, incoming) {
  const ranks = new Map(nodes.map((node) => [node.id, 0]))
  const indegree = new Map(nodes.map((node) => [node.id, incoming.get(node.id).length]))
  const queue = nodes.filter((node) => indegree.get(node.id) === 0).map((node) => node.id)
  for (let index = 0; index < queue.length; index++) {
    const id = queue[index]
    const nextRank = ranks.get(id) + 1
    for (const edge of outgoing.get(id)) {
      if (ranks.get(edge.target) < nextRank) ranks.set(edge.target, nextRank)
      indegree.set(edge.target, indegree.get(edge.target) - 1)
      if (indegree.get(edge.target) === 0) queue.push(edge.target)
    }
  }
  if (queue.length !== nodes.length) {
    for (let pass = 0; pass < nodes.length; pass++) {
      for (const edge of edges) {
        if (!ranks.has(edge.source) || !ranks.has(edge.target)) continue
        const nextRank = Math.min(ranks.get(edge.source) + 1, nodes.length)
        if (ranks.get(edge.target) < nextRank) ranks.set(edge.target, nextRank)
      }
    }
  }
  return { ranks, maxRank: Math.max(0, ...ranks.values()) }
}

function pointsToPath(points) {
  let d = `M${round(points[0].x)},${round(points[0].y)}`
  for (let index = 1; index < points.length; index++) {
    const previous = points[index - 1]
    const current = points[index]
    if (Math.abs(previous.x - current.x) < 0.05) {
      d += ` L${round(current.x)},${round(current.y)}`
    } else {
      const middleY = round((previous.y + current.y) / 2)
      d += ` C${round(previous.x)},${middleY} ${round(current.x)},${middleY} ${round(current.x)},${round(current.y)}`
    }
  }
  return d
}

export function buildDiagram(definition) {
  const nodes = definition.nodes || []
  const edges = definition.edges || []
  if (!nodes.length) {
    return {
      nodes: [],
      routes: [],
      width: CANVAS_MIN_WIDTH,
      height: CANVAS_MIN_HEIGHT,
      crossings: 0
    }
  }
  const nodeIds = new Set(nodes.map((node) => node.id))
  const outgoing = new Map(nodes.map((node) => [node.id, []]))
  const incoming = new Map(nodes.map((node) => [node.id, []]))
  for (const edge of edges) {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) continue
    outgoing.get(edge.source).push(edge)
    incoming.get(edge.target).push(edge)
  }
  const { ranks, maxRank } = assignRanks(nodes, edges, outgoing, incoming)

  const items = new Map()
  for (const node of nodes) {
    items.set(node.id, { ...node, kind: 'real', rank: ranks.get(node.id) })
  }
  const successors = new Map(nodes.map((node) => [node.id, []]))
  const predecessors = new Map(nodes.map((node) => [node.id, []]))
  const routes = []
  const routeByEdge = new Map()
  let laneCount = 0
  for (const node of nodes) {
    const nodeEdges = outgoing.get(node.id)
    if (node.type === 'condition') {
      nodeEdges.sort((a, b) => Number(b.condition === true) - Number(a.condition === true))
    }
    for (const edge of nodeEdges) {
      const source = items.get(edge.source)
      const target = items.get(edge.target)
      const chain = [source.id]
      if (target.rank > source.rank) {
        for (let rank = source.rank + 1; rank < target.rank; rank++) {
          let id = `__lane_${laneCount++}`
          while (items.has(id)) id = `__lane_${laneCount++}`
          items.set(id, { id, kind: 'dummy', rank })
          successors.set(id, [])
          predecessors.set(id, [])
          chain.push(id)
        }
        chain.push(target.id)
        for (let index = 0; index < chain.length - 1; index++) {
          successors.get(chain[index]).push(chain[index + 1])
          predecessors.get(chain[index + 1]).push(chain[index])
        }
      } else chain.push(target.id)
      const route = { edge, chain, index: routes.length }
      routes.push(route)
      routeByEdge.set(edge, route)
    }
  }

  const rankIds = Array.from({ length: maxRank + 1 }, () => [])
  const placed = new Set()
  const start = nodes.find((node) => node.type === 'start')
  for (let rank = 0; rank <= maxRank; rank++) {
    if (rank === 0) {
      if (start && items.get(start.id).rank === 0) {
        rankIds[0].push(start.id)
        placed.add(start.id)
      }
      for (const node of nodes) {
        if (items.get(node.id).rank === 0 && !placed.has(node.id)) {
          rankIds[0].push(node.id)
          placed.add(node.id)
        }
      }
      continue
    }
    for (const id of rankIds[rank - 1]) {
      for (const next of successors.get(id)) {
        if (items.get(next).rank === rank && !placed.has(next)) {
          rankIds[rank].push(next)
          placed.add(next)
        }
      }
    }
    for (const [id, item] of items) {
      if (item.rank === rank && !placed.has(id)) {
        rankIds[rank].push(id)
        placed.add(id)
      }
    }
  }
  for (const [id, item] of items) {
    if (placed.has(id)) continue
    while (rankIds.length <= item.rank) rankIds.push([])
    rankIds[item.rank].push(id)
    placed.add(id)
  }

  const countCrossings = (order) => {
    const positions = order.map((ids) => new Map(ids.map((id, index) => [id, index])))
    let total = 0
    for (let rank = 0; rank < maxRank; rank++) {
      const links = []
      for (const [source, id] of order[rank].entries()) {
        for (const next of successors.get(id)) {
          if (items.get(next).rank === rank + 1) {
            links.push([source, positions[rank + 1].get(next)])
          }
        }
      }
      for (let left = 0; left < links.length; left++) {
        for (let right = left + 1; right < links.length; right++) {
          if ((links[left][0] - links[right][0]) * (links[left][1] - links[right][1]) < 0) {
            total++
          }
        }
      }
    }
    return total
  }
  const sortRank = (ids, neighbors, neighborPositions) => {
    const scored = ids.map((id, index) => {
      const linked = neighbors.get(id).filter((other) => neighborPositions.has(other))
      const score = linked.length
        ? linked.reduce((sum, other) => sum + neighborPositions.get(other), 0) / linked.length
        : index
      return { id, score, index }
    })
    scored.sort((a, b) => a.score - b.score || a.index - b.index)
    return scored.map((entry) => entry.id)
  }
  let best = rankIds.map((ids) => [...ids])
  let bestCrossings = countCrossings(best)
  let current = best.map((ids) => [...ids])
  for (let iteration = 0; iteration < 4; iteration++) {
    const down = current.map((ids) => [...ids])
    for (let rank = 1; rank <= maxRank; rank++) {
      const previous = new Map(down[rank - 1].map((id, index) => [id, index]))
      down[rank] = sortRank(down[rank], predecessors, previous)
    }
    const downCrossings = countCrossings(down)
    if (downCrossings < bestCrossings) {
      best = down.map((ids) => [...ids])
      bestCrossings = downCrossings
    }
    const up = down.map((ids) => [...ids])
    for (let rank = maxRank - 1; rank >= 0; rank--) {
      const next = new Map(up[rank + 1].map((id, index) => [id, index]))
      up[rank] = sortRank(up[rank], successors, next)
    }
    const upCrossings = countCrossings(up)
    if (upCrossings < bestCrossings) {
      best = up.map((ids) => [...ids])
      bestCrossings = upCrossings
    }
    current = up
  }

  const centers = new Map()
  for (const ids of best) {
    let cursor = 0
    ids.forEach((id, index) => {
      if (index > 0) cursor += minDistance(items.get(ids[index - 1]), items.get(id))
      centers.set(id, cursor)
    })
    if (ids.length) {
      const middle = (centers.get(ids[0]) + centers.get(ids[ids.length - 1])) / 2
      ids.forEach((id) => centers.set(id, centers.get(id) - middle))
    }
  }
  for (let iteration = 0; iteration < 8; iteration++) {
    const ranksToVisit = iteration % 2 === 0 ? best : [...best].reverse()
    for (const ids of ranksToVisit) {
      if (!ids.length) continue
      const desired = ids.map((id) => {
        const linked = [...predecessors.get(id), ...successors.get(id)].filter(
          (other) => Math.abs(items.get(other).rank - items.get(id).rank) === 1
        )
        return linked.length
          ? linked.reduce((sum, other) => sum + centers.get(other), 0) / linked.length
          : centers.get(id)
      })
      const next = [...desired]
      for (let index = 1; index < ids.length; index++) {
        next[index] = Math.max(
          next[index],
          next[index - 1] + minDistance(items.get(ids[index - 1]), items.get(ids[index]))
        )
      }
      for (let index = ids.length - 2; index >= 0; index--) {
        next[index] = Math.min(
          next[index],
          next[index + 1] - minDistance(items.get(ids[index]), items.get(ids[index + 1]))
        )
      }
      const desiredMean = desired.reduce((sum, value) => sum + value, 0) / ids.length
      const nextMean = next.reduce((sum, value) => sum + value, 0) / ids.length
      const shift = desiredMean - nextMean
      ids.forEach((id, index) => centers.set(id, next[index] + shift))
    }
  }

  let minX = Infinity
  let maxX = -Infinity
  for (const item of items.values()) {
    const x = centers.get(item.id)
    const halfWidth = item.kind === 'real' ? NODE_WIDTH / 2 : LANE_GAP
    minX = Math.min(minX, x - halfWidth)
    maxX = Math.max(maxX, x + halfWidth)
  }
  const contentWidth = maxX - minX
  const width = Math.max(CANVAS_MIN_WIDTH, Math.ceil(contentWidth + CANVAS_PADDING * 2))
  const shiftX = (width - contentWidth) / 2 - minX
  const positions = new Map([...centers].map(([id, x]) => [id, x + shiftX]))
  const layoutNodes = nodes.map((node) => {
    const item = items.get(node.id)
    return {
      ...node,
      x: round(positions.get(node.id) - NODE_WIDTH / 2),
      y: TOP_MARGIN + item.rank * RANK_STEP,
      rank: item.rank
    }
  })
  const height = Math.max(
    CANVAS_MIN_HEIGHT,
    Math.ceil(Math.max(...layoutNodes.map((node) => node.y + NODE_HEIGHT)) + 70)
  )

  const conditionSides = new Map()
  for (const node of layoutNodes) {
    if (node.type !== 'condition') continue
    const nodeEdges = outgoing.get(node.id) || []
    const trueEdge = nodeEdges.find((edge) => edge.condition === true)
    const falseEdge = nodeEdges.find((edge) => edge.condition === false)
    if (!trueEdge || !falseEdge) continue
    const trueRoute = routeByEdge.get(trueEdge)
    const falseRoute = routeByEdge.get(falseEdge)
    if (!trueRoute || !falseRoute) continue
    const trueFirst = positions.get(trueRoute.chain[1])
    const falseFirst = positions.get(falseRoute.chain[1])
    if (trueFirst === undefined || falseFirst === undefined) continue
    conditionSides.set(node.id, { trueOnLeft: trueFirst <= falseFirst })
  }
  const layoutById = new Map(layoutNodes.map((node) => [node.id, node]))
  const routeLayouts = routes
    .map(({ edge, chain, index }) => {
      const source = layoutById.get(edge.source)
      const target = layoutById.get(edge.target)
      if (!source || !target) return null
      const sourceCenter = positions.get(source.id)
      const targetCenter = positions.get(target.id)
      const sourceBottom = source.y + NODE_HEIGHT
      let portOffset = 0
      if (source.type === 'condition' && edge.condition !== null) {
        const trueOnLeft = conditionSides.get(source.id)?.trueOnLeft ?? true
        const onLeft = edge.condition === true ? trueOnLeft : !trueOnLeft
        portOffset = onLeft ? -BRANCH_PORT : BRANCH_PORT
      }
      const startX = sourceCenter + portOffset
      const points = [{ x: startX, y: sourceBottom }]
      for (const laneId of chain.slice(1, -1)) {
        const lane = items.get(laneId)
        const laneX = positions.get(laneId)
        const laneTop = TOP_MARGIN + lane.rank * RANK_STEP
        points.push({ x: laneX, y: laneTop })
        points.push({ x: laneX, y: laneTop + NODE_HEIGHT })
      }
      points.push({ x: targetCenter, y: target.y })
      let label = null
      if (edge.condition !== null) {
        const first = points[1] || points[0]
        const curveX = startX + (first.x - startX) * 0.24
        const onLeft = portOffset < 0
        label = {
          x: round(curveX + (onLeft ? -6 : 6)),
          y: sourceBottom + 16,
          anchor: onLeft ? 'end' : 'start'
        }
      }
      return {
        key: `${index}:${edge.source}:${edge.condition}`,
        source: edge.source,
        target: edge.target,
        condition: edge.condition,
        d: pointsToPath(points),
        points: points.map(({ x, y }) => ({ x: round(x), y: round(y) })),
        label
      }
    })
    .filter(Boolean)

  return {
    nodes: layoutNodes,
    routes: routeLayouts,
    width,
    height,
    crossings: bestCrossings
  }
}
export function layoutGraph(definition) {
  return buildDiagram(definition).nodes
}
export function insertNode(definition, edge, type, name, ticketType) {
  const node = {
    id: `${type}_${crypto.randomUUID().slice(0, 8)}`,
    type,
    name,
    config:
      type === 'approval' ? newApproval(ticketType) : type === 'cc' ? { users: [] } : newCondition()
  }
  definition.nodes.push(node)
  const target = edge.target
  edge.target = node.id
  if (type === 'condition') {
    // Separate branch cards make the branch meaning visible and editable.
    const branch = {
      id: `approval_${crypto.randomUUID().slice(0, 8)}`,
      type: 'approval',
      name: '',
      config: newApproval(ticketType)
    }
    definition.nodes.push(branch)
    definition.edges.push(
      { source: node.id, target: branch.id, condition: true },
      { source: node.id, target, condition: false },
      { source: branch.id, target, condition: null }
    )
  } else definition.edges.push({ source: node.id, target, condition: null })
  return node
}
export function removeNode(definition, id) {
  const node = definition.nodes.find((n) => n.id === id)
  if (!node || !['approval', 'cc'].includes(node.type)) return false
  const next = definition.edges.find((e) => e.source === id)?.target
  // A condition cannot point both branches at the same node.
  if (
    definition.edges.some(
      (e) =>
        e.target === id &&
        definition.edges.some(
          (other) => other !== e && other.source === e.source && other.target === next
        )
    )
  ) {
    return false
  }
  definition.edges
    .filter((e) => e.target === id)
    .forEach((e) => {
      e.target = next
    })
  definition.edges = definition.edges.filter((e) => e.source !== id)
  definition.nodes = definition.nodes.filter((n) => n.id !== id)
  return true
}
