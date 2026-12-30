import { quotedKeyword, tokenize } from './expression.js'

// A menu selection (including Enter or Tab) confirms the syntax already in
// the draft. Keep fields and joins separate so editing a value or deleting
// the last join doesn't make the earlier conditions look hand-typed.
export function confirmedSyntax(text, tokens, pos) {
  const spans = []
  for (const { start, valueStart } of tokens.clauses) {
    if (valueStart > start) spans.push({ start, end: valueStart })
  }
  for (const { start, end, type } of tokens.highlights) {
    if (type === 'join' || (type === 'operator' && '()（）'.includes(text[start]))) {
      spans.push({ start, end })
    }
  }
  // EXCLUDE can be selected before a field exists.
  if (text[pos - 1] === '-' && !spans.some(({ end }) => end === pos)) {
    spans.push({ start: pos - 1, end: pos })
  }
  return spans.sort((a, b) => a.start - b.start)
}

// Discard only the spans touched by a replacement. Browser input offsets
// and the parser both count UTF-16 code units.
export function replaceSyntax(spans, start, end, length) {
  const delta = length - (end - start)
  const kept = []
  for (const span of spans) {
    if (span.end <= start) kept.push(span)
    else if (span.start >= end) {
      kept.push({ ...span, start: span.start + delta, end: span.end + delta })
    }
  }
  return kept
}

export function trackInput(spans, previous, text, caret, selection) {
  if (!spans.length || !text) return []
  // A paste may replace a selection with identical text. Use the original
  // selection when available, even when comparing the two strings cannot.
  const prefix = Math.min(selection?.start ?? caret, caret)
  let start = 0
  while (start < prefix && previous[start] === text[start]) start++
  let end = previous.length
  let to = text.length
  const limit = Math.max(start, selection?.end ?? start)
  while (end > limit && to > caret && previous[end - 1] === text[to - 1]) {
    end--
    to--
  }
  return replaceSyntax(spans, start, end, to - start)
}

// Only hand-typed syntax should offer literal search. Ignore automatic
// grouping for this check, but keep the original draft for submission.
function inputPart(text, spans, caret) {
  let plain = ''
  let start = 0
  let end
  let from = 0
  for (const span of spans) {
    plain += text.slice(from, span.start)
    from = span.end
    if (span.automatic) continue
    if (span.end > caret) end ??= plain.length
    plain += text.slice(span.start, span.end)
    if (span.end <= caret) start = plain.length
  }
  plain += text.slice(from)
  return { plain, start, end: end ?? plain.length }
}

function containsSyntax(raw, tokens, start, end) {
  return (
    tokens.error ||
    tokens.highlights.some(
      (part) => part.type !== 'value' && part.start >= start && part.end <= end
    ) ||
    (raw.includes('|') && quotedKeyword(raw) == null) ||
    raw === '-' ||
    raw === '^'
  )
}

export function searchAction(text, tokens, schema, spans, caret) {
  if (!schema.keyword.operators.length) return
  const { plain, start, end } = inputPart(text, spans, caret)
  const raw = plain.slice(start, end).trim()
  if (!raw || plain[start - 1] === '-') return
  // Resolve syntax in context. In "name:username:abc" the second colon is
  // already part of the value, so it needs no alternate interpretation.
  const typed = plain === text ? tokens : tokenize(plain, schema)
  if (containsSyntax(raw, typed, start, end)) {
    // Quote the entire visible input as a single keyword, including field
    // prefixes and joins, just like enclosing the draft in double quotes.
    return { value: JSON.stringify(text), literal: true }
  }
  if (start === 0 && end === plain.length) return { value: text, literal: false }
}
