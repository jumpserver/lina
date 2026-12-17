function indentWidth(indent) {
  let columns = 0
  for (const char of indent) {
    if (char === '\t') columns += 2 - (columns % 2)
    else columns += char === '\u3000' ? 2 : 1
  }
  return columns / 2
}

export default function preserveParagraphIndent(md) {
  const paragraphs = new WeakSet()
  md.core.ruler.before('inline', 'paragraph_indent', ({ src, tokens }) => {
    const lines = src.split('\n')
    for (const [index, token] of tokens.entries()) {
      if (token.type === 'code_block' && token.level === 0) {
        // Keep Markdown's code semantics but remember the indentation it consumed.
        token.attrJoin('class', 'markdown-indented-code')
        token.meta = {
          lineIndents: lines.slice(...token.map).map((line) => line.match(/^[ \t\u3000]*/)[0])
        }
        continue
      }
      if (
        token.type !== 'inline' ||
        token.level !== 1 ||
        tokens[index - 1]?.type !== 'paragraph_open'
      ) {
        continue
      }
      // The paragraph block rule trimmed the first line before passing it to the inline parser.
      token.content = lines[token.map[0]].match(/^[ \t]*/)[0] + token.content
      paragraphs.add(token.children)
    }
  })

  md.inline.ruler.before('text', 'paragraph_indent', (state, silent) => {
    if (silent || !paragraphs.has(state.tokens)) return false
    const { pos, src } = state
    let start = pos
    if (pos > 0) {
      if (state.pending || state.tokens.at(-1)?.tag !== 'br') return false
      // A soft or hard break has already consumed the next line's ASCII spaces and tabs.
      while (src[start - 1] === ' ' || src[start - 1] === '\t') start--
      if (src[start - 1] !== '\n') return false
    }
    let end = pos
    while (end < state.posMax && /[ \t\u3000]/.test(src[end])) end++
    if (start === end) return false

    state.push('paragraph_indent', 'span', 0).content = src.slice(start, end)
    state.pos = end
    // When the break already consumed every space, let the next rule parse the current character.
    return end > pos
  })
  function renderIndent(indent, text = indent) {
    return `<span class="markdown-paragraph-indent" style="--indent-width:${indentWidth(indent)}">${md.utils.escapeHtml(text)}</span>`
  }
  md.renderer.rules.paragraph_indent = (tokens, index) => renderIndent(tokens[index].content)
  const renderCode = md.renderer.rules.code_block
  md.renderer.rules.code_block = (tokens, index, options, env, renderer) => {
    const token = tokens[index]
    const indents = token.meta?.lineIndents
    if (!indents) return renderCode(tokens, index, options, env, renderer)
    const code = token.content.split('\n').map((line, row) => {
      if (!indents[row]) return md.utils.escapeHtml(line)
      const remaining = line.match(/^[ \t\u3000]*/)[0]
      return (
        renderIndent(indents[row], remaining) + md.utils.escapeHtml(line.slice(remaining.length))
      )
    })
    return `<pre${renderer.renderAttrs(token)}><code>${code.join('\n')}</code></pre>\n`
  }
}
