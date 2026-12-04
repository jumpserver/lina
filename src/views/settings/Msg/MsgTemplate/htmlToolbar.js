function wrap(source, range, opening, closing) {
  const { from, to, anchor, head } = range
  const text = source.slice(from, to)
  let start = from + opening.length
  let end = to + opening.length
  let changes = { from, to, insert: opening + text + closing }
  if (
    from >= opening.length &&
    source.slice(from - opening.length, from) === opening &&
    source.slice(to, to + closing.length) === closing
  ) {
    changes = [
      { from: from - opening.length, to: from, insert: '' },
      { from: to, to: to + closing.length, insert: '' }
    ]
    start = from - opening.length
    end = to - opening.length
  } else if (text.startsWith(opening) && text.endsWith(closing)) {
    changes = { from, to, insert: text.slice(opening.length, -closing.length) }
    start = from
    end = to - opening.length - closing.length
  }
  return {
    changes,
    selection: anchor > head ? { anchor: end, head: start } : { anchor: start, head: end }
  }
}

function paragraph(source, range) {
  const before = source.slice(0, range.from)
  const lastOpening = Array.from(before.matchAll(/<p\b[^>]*>/gi)).at(-1)
  const lastClosing = Array.from(before.matchAll(/<\/p\s*>/gi)).at(-1)
  const nextClosing = source.slice(range.to).search(/<\/p\s*>/i)
  if (lastOpening && (!lastClosing || lastOpening.index > lastClosing.index) && nextClosing >= 0) {
    return null
  }
  let target = range
  if (range.from === range.to) {
    const from = range.from === 0 ? 0 : source.lastIndexOf('\n', range.from - 1) + 1
    const nextBreak = source.indexOf('\n', range.to)
    const to = nextBreak < 0 ? source.length : nextBreak
    const line = source.slice(from, to)
    if (!/<\/?[a-z]/i.test(line)) target = { ...range, from, to }
  }
  const text = source.slice(target.from, target.to)
  if (/^\s*<p\b[^>]*>[\s\S]*<\/p\s*>\s*$/i.test(text)) return null
  const edit = wrap(source, target, '<p>', '</p>')
  if (range.from === range.to) edit.selection = { anchor: range.from + 3, head: range.head + 3 }
  return edit
}

export function createHtmlEdit(source, range, command, { linkText = '' } = {}) {
  if (command === 'paragraph') return paragraph(source, range)
  if (command === 'bold') return wrap(source, range, '<strong>', '</strong>')
  if (command === 'italic') return wrap(source, range, '<em>', '</em>')
  if (command === 'heading') return wrap(source, range, '<h2>', '</h2>')
  if (command === 'quote') return wrap(source, range, '<blockquote>\n', '\n</blockquote>')
  const text = source.slice(range.from, range.to)
  if (command === 'code') {
    return text.includes('\n')
      ? wrap(source, range, '<pre><code>', '</code></pre>')
      : wrap(source, range, '<code>', '</code>')
  }
  if (command === 'unorderedList' || command === 'orderedList') {
    const tag = command === 'orderedList' ? 'ol' : 'ul'
    const opening = `<${tag}>\n`
    const items = text
      .split('\n')
      .map((line) => (/^\s*{%[\s\S]*%}\s*$/.test(line) ? line : `  <li>${line}</li>`))
      .join('\n')
    const insert = `${opening}${items}\n</${tag}>`
    const start = range.from + opening.length + (text ? 0 : '  <li>'.length)
    const end = text ? range.from + opening.length + items.length : start
    return {
      changes: { from: range.from, to: range.to, insert },
      selection: { anchor: start, head: end }
    }
  }
  if (command === 'link') {
    const isUrl = /^https?:\/\/\S+$/.test(text)
    const label = !text || isUrl ? linkText : text
    const url = isUrl
      ? text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
      : 'https://'
    const opening = `<a href="${url}">`
    const start = !text || isUrl ? range.from + opening.length : range.from + '<a href="'.length
    const end = start + (!text || isUrl ? label.length : url.length)
    return {
      changes: { from: range.from, to: range.to, insert: `${opening}${label}</a>` },
      selection: { anchor: start, head: end }
    }
  }
  return null
}
