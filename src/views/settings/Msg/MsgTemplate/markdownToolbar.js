function selection(from, to, reversed = false) {
  return reversed ? { anchor: to, head: from } : { anchor: from, head: to }
}

function wrapInline(source, range, marker) {
  const { from, to } = range
  const text = source.slice(from, to)
  const size = marker.length
  const reversed = range.anchor > range.head
  const italicOutside =
    marker !== '*' ||
    ((source.slice(0, from).match(/\*+$/)?.[0].length || 0) % 2 === 1 &&
      (source.slice(to).match(/^\*+/)?.[0].length || 0) % 2 === 1)
  if (
    from >= size &&
    source.slice(from - size, from) === marker &&
    source.slice(to, to + size) === marker &&
    italicOutside
  ) {
    return {
      changes: [
        { from: from - size, to: from, insert: '' },
        { from: to, to: to + size, insert: '' }
      ],
      selection: selection(from - size, to - size, reversed)
    }
  }
  const italicSelected =
    marker !== '*' ||
    ((text.match(/^\*+/)?.[0].length || 0) % 2 === 1 &&
      (text.match(/\*+$/)?.[0].length || 0) % 2 === 1)
  if (
    text.length >= size * 2 &&
    text.startsWith(marker) &&
    text.endsWith(marker) &&
    italicSelected
  ) {
    return {
      changes: { from, to, insert: text.slice(size, -size) },
      selection: selection(from, to - size * 2, reversed)
    }
  }
  return {
    changes: { from, to, insert: `${marker}${text}${marker}` },
    selection: selection(from + size, to + size, reversed)
  }
}

function formatLines(source, range, command) {
  const from = range.from === 0 ? 0 : source.lastIndexOf('\n', range.from - 1) + 1
  const lastPosition =
    range.to > range.from && source[range.to - 1] === '\n' ? range.to - 1 : range.to
  const nextBreak = source.indexOf('\n', lastPosition)
  const to = nextBreak < 0 ? source.length : nextBreak
  const lines = source.slice(from, to).split('\n')
  const currentPrefix =
    command === 'heading'
      ? /^(\s*)(#{1,6}\s+)/
      : command === 'quote'
        ? /^(\s*)(>\s?)/
        : /^(\s*)(?:([-+*]\s+|\d+[.)]\s+))/
  const enabled =
    command === 'heading'
      ? /^\s*##\s+/
      : command === 'quote'
        ? /^\s*>\s?/
        : command === 'orderedList'
          ? /^\s*\d+[.)]\s+/
          : /^\s*[-+*]\s+/
  const activeLines = lines.filter((line) => line.trim())
  const remove = activeLines.length > 0 && activeLines.every((line) => enabled.test(line))
  let position = from
  let listIndex = 0
  const changes = []
  for (const line of lines) {
    if (line.trim() || lines.length === 1) {
      const current = line.match(currentPrefix)
      const indent = current?.[1] || line.match(/^\s*/)[0]
      const oldPrefix = current?.[2] || ''
      const insert = remove
        ? ''
        : command === 'heading'
          ? '## '
          : command === 'quote'
            ? '> '
            : command === 'orderedList'
              ? `${++listIndex}. `
              : '- '
      changes.push({
        from: position + indent.length,
        to: position + indent.length + oldPrefix.length,
        insert
      })
    }
    position += line.length + 1
  }
  const map = (value) => {
    let offset = 0
    for (const change of changes) {
      if (value < change.from) break
      if (value <= change.to) return change.from + offset + change.insert.length
      offset += change.insert.length - (change.to - change.from)
    }
    return value + offset
  }
  return { changes, selection: { anchor: map(range.anchor), head: map(range.head) } }
}

function insertCode(source, range) {
  const text = source.slice(range.from, range.to)
  if (!text.includes('\n')) {
    const marker = '`'.repeat(
      Math.max(1, ...Array.from(text.matchAll(/`+/g), (match) => match[0].length + 1))
    )
    return wrapInline(source, range, marker)
  }
  const fence = '`'.repeat(
    Math.max(3, ...Array.from(text.matchAll(/`+/g), (match) => match[0].length + 1))
  )
  const prefix = (range.from && source[range.from - 1] !== '\n' ? '\n\n' : '') + `${fence}\n`
  const suffix =
    `\n${fence}` + (range.to < source.length && source[range.to] !== '\n' ? '\n\n' : '')
  return {
    changes: { from: range.from, to: range.to, insert: prefix + text + suffix },
    selection: selection(
      range.from + prefix.length,
      range.to + prefix.length,
      range.anchor > range.head
    )
  }
}

export function createMarkdownEdit(source, range, command, { linkText = '' } = {}) {
  if (command === 'bold') return wrapInline(source, range, '**')
  if (command === 'italic') return wrapInline(source, range, '*')
  if (['heading', 'unorderedList', 'orderedList', 'quote'].includes(command)) {
    return formatLines(source, range, command)
  }
  if (command === 'code') return insertCode(source, range)
  if (command === 'link') {
    const text = source.slice(range.from, range.to)
    const isUrl = /^https?:\/\/\S+$/.test(text)
    const label = !text || isUrl ? linkText : text
    const url = isUrl ? text : 'https://'
    const start = !text || isUrl ? range.from + 1 : range.from + label.length + 3
    return {
      changes: { from: range.from, to: range.to, insert: `[${label}](${url})` },
      selection: selection(start, start + (!text || isUrl ? label.length : url.length))
    }
  }
  return null
}
