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
