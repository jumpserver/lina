import { conditionValues } from './fields.js'
import { replaceSyntax } from './searchAction.js'

// Group only when completing a join from the suggestions menu.
// Keep a chain of identical joins flat. At the first change of operator,
// wrap only runs that use the other operator, never an existing group.
// Lexer offsets keep quotes, translated labels and literal '(' intact.
export function groupForJoin(text, tokens, pos, spans) {
  const unchanged = { text, pos, spans }
  if (tokens.error === 'SearchNestedGroup') return unchanged
  // A trailing word such as "or" could still become "order".
  const joins = tokens.joins.filter(
    (join) => !join.block && (join.implicit || join.end < text.length)
  )
  if (joins.length < 2) return unchanged
  const groups = tokens.clauses.filter((clause) => clause.openAt != null)
  const before = (pos) => text.slice(0, pos).trimEnd().length
  const after = (pos) => pos + text.slice(pos).match(/^\s*/u)[0].length
  const outer = tokens.blocks
    ? joins.find((join) =>
        tokens.clauses.some(
          (clause) => clause.closeAt === before(join.start) - 1 || clause.openAt === after(join.end)
        )
      )
    : joins.find((join) => join.value !== joins[0].value)
  if (!outer) return unchanged

  const edits = []
  let from = after(0)
  let inner = false
  function finishRun(to) {
    // A change between explicitly bracketed groups is an invalid mix of
    // outer joins. Let validation explain it instead of adding nesting.
    if (!inner || groups.some(({ openAt }) => openAt >= from && openAt < to)) return
    edits.push([from, '('], [to, ')'])
  }
  for (const join of joins) {
    if (join.value !== outer.value) {
      inner = true
      continue
    }
    finishRun(before(join.start))
    from = after(join.end)
    if (join.implicit && inner) edits.push([from, 'AND '])
    inner = false
  }
  finishRun(text.length)
  // Track each insertion separately so the enclosed syntax survives grouping.
  for (const [at, chars] of edits.reverse()) {
    text = text.slice(0, at) + chars + text.slice(at)
    spans = replaceSyntax(spans, at, at, chars.length)
    spans.push({
      kind: chars === 'AND ' ? 'join' : 'group',
      start: at,
      end: at + chars.trim().length
    })
    if (pos > at || (pos === at && chars === '(')) pos += chars.length
  }
  return { text, pos, spans }
}

export function joinAtCaret(tokens, pos) {
  if (!tokens.blocks) return
  const clause = tokens.clauses.find((item) => item.start <= pos && pos <= item.end)
  // A bare sibling may be extended into its own group on the next switch.
  if (clause && !clause.block) return
  return tokens.joins.find((join) => join.block === (clause?.block || 0))?.value
}

export function expressionLogic(tokens) {
  const levels = new Map()
  for (const { block, value } of tokens.joins) {
    if (levels.has(block) && levels.get(block) !== value) {
      return { error: 'SearchMixedLogic', betweenGroups: !!tokens.blocks && !block }
    }
    levels.set(block, value)
  }
  const outer = tokens.blocks ? levels.get(0) || 'AND' : 'AND'
  const logic = tokens.clauses.map(({ block }) => ({
    block,
    inner: levels.get(block) || 'AND',
    outer
  }))
  return { logic }
}

// A block's inner and outer relations travel with its tags when a saved
// expression is restored, edited or joined with another submission.
export function logicalBlocks(conditions) {
  const blocks = []
  for (const tag of conditions) {
    const { block, inner, outer } = tag.logic || {
      block: tag.orGroup || 0,
      inner: tag.orGroup ? 'OR' : 'AND',
      outer: 'AND'
    }
    const last = blocks.at(-1)
    if (last && block === last.block && inner === last.inner) last.tags.push(tag)
    else blocks.push({ block, inner, outer, tags: [tag] })
  }
  return blocks
}

// Core already accepts an AND of OR groups. For an outer OR, distribute
// only the AND blocks, e.g. (A AND B) OR C -> (A OR C) AND (B OR C).
// Bound the product before allocating it, using Core's 32-value limit.
export const maxOrTerms = 32
const cost = (group) => group.reduce((sum, tag) => sum + conditionValues(tag).length, 0)
function alternativeGroups(conditions) {
  const blocks = logicalBlocks(conditions)
  if (blocks.length < 2 || blocks[0].outer !== 'OR') {
    return blocks
      .filter(({ inner, tags }) => inner === 'OR' && tags.length > 1)
      .map(({ tags }) => tags)
  }
  if (conditions.length > maxOrTerms) return null
  let product = [[]]
  for (const { inner, tags } of blocks) {
    const options = inner === 'OR' ? [tags] : tags.map((tag) => [tag])
    if (product.length * options.length > maxOrTerms / 2) return null
    product = product.flatMap((left) => options.map((right) => left.concat(right)))
  }
  return product
}

// A submission stays intact through parsing, display, storage and replay.
// New drafts have no ID yet. Older chips can carry just a conditionKey.
export function groupSubmissions(tags = []) {
  const batches = new Map()
  for (const tag of tags) {
    const id = tag.groupId || tag.conditionKey
    if (!batches.has(id)) batches.set(id, [])
    batches.get(id).push(tag)
  }
  return batches
}

export function compileAlternatives(tags, reservedTerms = 0) {
  const groups = []
  let remaining = maxOrTerms - reservedTerms
  if (remaining < 0) return { error: 'SearchTooManyAlternatives' }
  for (const batch of groupSubmissions(tags).values()) {
    const alternatives = alternativeGroups(batch)
    if (!alternatives) return { error: 'SearchTooManyAlternatives' }
    for (const group of alternatives) {
      remaining -= cost(group)
      if (remaining < 0) return { error: 'SearchTooManyAlternatives' }
      groups.push(group)
    }
  }
  return { groups, members: new Set(groups.flat()) }
}
