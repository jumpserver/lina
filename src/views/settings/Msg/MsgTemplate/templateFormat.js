import MarkdownIt from 'markdown-it'
import TurndownService from 'turndown'

const markdown = new MarkdownIt({ html: true, linkify: true, breaks: true })
const htmlTag = /<!--[^]*?-->|<\/?([a-z][\w:-]*)\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi
const voidTags = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr'
])
const templateToken =
  /{%\s*verbatim(?:\s+\w+)?\s*%}[\s\S]*?{%\s*endverbatim(?:\s+\w+)?\s*%}|{{[\s\S]*?}}|{%[\s\S]*?%}|{#[\s\S]*?#}/g
const templateControl =
  /{%\s*(?:if|elif|else|endif|for|empty|endfor|with|endwith|autoescape|endautoescape|block|endblock|filter|endfilter|spaceless|endspaceless|comment|endcomment|verbatim|endverbatim)\b/
const htmlBlockTags = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'details',
  'dialog',
  'div',
  'dl',
  'fieldset',
  'figure',
  'footer',
  'form',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hr',
  'main',
  'nav',
  'ol',
  'p',
  'pre',
  'section',
  'style',
  'script',
  'table',
  'ul'
])
const blockMarker = (marker) => `<jms-template-block>${marker}</jms-template-block>`

// Parsers must never interpret Django expressions as Markdown punctuation or
// HTML attributes. Restore their exact spelling after conversion, including
// filters, quotes, URL placeholders and control-flow tags.
function protectTemplateTokens(
  source,
  { standaloneComments = false, standaloneBlocks = false } = {}
) {
  let prefix = 'jmstemplatetoken'
  while (source.includes(prefix)) prefix += 'x'
  const tokens = []
  const text = source.replace(templateToken, (token, offset) => {
    const marker = `${prefix}${tokens.length}end`
    tokens.push([marker, token])
    const lineStart = source.lastIndexOf('\n', offset - 1) + 1
    const nextLine = source.indexOf('\n', offset + token.length)
    const lineEnd = nextLine < 0 ? source.length : nextLine
    const standalone =
      token.startsWith('{%') &&
      !/^{%\s*(?:trans|translate|firstof|now|widthratio)\b/.test(token) &&
      !source.slice(lineStart, offset).trim() &&
      !source.slice(offset + token.length, lineEnd).trim()
    if (standaloneBlocks && standalone) return blockMarker(marker)
    return standaloneComments && standalone ? `<!--${marker}-->` : marker
  })
  return {
    text,
    restore(value) {
      for (const [marker, token] of tokens) {
        value = value
          .replaceAll(`<!--${marker}-->`, () => token)
          .replaceAll(`&lt;!--${marker}--&gt;`, () => token)
          .replaceAll(marker, () => token)
      }
      return value
    }
  }
}

const markdownTags = new Set([
  'P',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'BLOCKQUOTE',
  'UL',
  'OL',
  'LI',
  'PRE',
  'CODE',
  'BR',
  'HR',
  'STRONG',
  'B',
  'EM',
  'I',
  'A',
  'IMG'
])
const markdownAttributes = {
  A: new Set(['href', 'title']),
  IMG: new Set(['src', 'alt', 'title']),
  OL: new Set(['start'])
}
const transparentTags = new Set(['DIV', 'SPAN'])
function keepHtml(node) {
  // Markdown links carry their label, destination and title. Presentation
  // attributes on an anchor must not prevent conversion of the link itself.
  if (node.nodeName === 'A' && node.hasAttribute('href')) return false
  if (transparentTags.has(node.nodeName) && !node.attributes.length) return false
  if (!markdownTags.has(node.nodeName)) return true
  return Array.from(node.attributes).some(
    (attribute) => !markdownAttributes[node.nodeName]?.has(attribute.name)
  )
}
function rawHtml(node) {
  return node.isBlock ? `\n\n${node.outerHTML}\n\n` : node.outerHTML
}
const turndown = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  bulletListMarker: '-',
  blankReplacement: (_content, node) =>
    keepHtml(node) ? rawHtml(node) : node.isBlock ? '\n\n' : ''
})
turndown.addRule('retainTemplateHtml', {
  filter: keepHtml,
  replacement: (_content, node) => rawHtml(node)
})
// A normal text placeholder loses its line boundary during DOM whitespace
// normalization. Keep control-flow lines and preserved HTML blocks separate
// from adjacent headings/list markers until Markdown has been generated.
turndown.addRule('templateBlockBoundary', {
  filter: 'jms-template-block',
  replacement: (content) => `\n\n${content}\n\n`
})

function hasComplexLayout(source) {
  // Email layouts, Outlook comments and template-controlled attributes cannot
  // be represented faithfully in Markdown. Keeping their raw HTML is valid
  // Markdown and avoids the browser parser normalizing/moving template tags.
  return (
    /<!doctype\b|<!--|<(?:html|head|body|table|thead|tbody|tfoot|tr|td|th|caption|colgroup|col|style|script|svg|form|iframe)\b/i.test(
      source
    ) ||
    /<[a-z][^>]*\s(?:style|class|id|data-[\w-]+)\s*=/i.test(source) ||
    /<[a-z][^>]*{%/i.test(source) ||
    // Unsupported HTML is retained as a raw block. Bypass Turndown's DOM
    // whitespace normalization so even unstyled wrappers keep their layout.
    Array.from(source.matchAll(htmlTag)).some(
      (match) => match[1] && !markdownTags.has(match[1].toUpperCase())
    )
  )
}

function rawHtmlEnd(source, preserveStructure = false) {
  const opening = source.match(/^<([a-z][\w:-]*)\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/i)
  if (!opening) return 0
  const name = opening[1].toLowerCase()
  const attributes = opening[0].slice(name.length + 1).replace(/\/?\s*>$/, '')
  const unsupportedAttributes = Array.from(
    attributes.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s]+))?/g)
  ).some((attribute) => !markdownAttributes[name.toUpperCase()]?.has(attribute[1].toLowerCase()))
  if (
    !preserveStructure &&
    markdownTags.has(name.toUpperCase()) &&
    !unsupportedAttributes &&
    !hasComplexLayout(opening[0]) &&
    !/jmstemplatetokenx*\d+end/.test(attributes)
  ) {
    if (name === 'ul' || name === 'ol') {
      // Markdown is compiled before Django expands branches/loops. Keep
      // conditions around individual list items inside their original list.
      // The marker alternative applies while rendering protected Markdown.
      const length = rawHtmlEnd(source, true)
      const list = source.slice(0, length)
      if (length && (templateControl.test(list) || /jmstemplatetokenx*\d+end/.test(list))) {
        return length
      }
    }
    return 0
  }
  if (voidTags.has(name) || /\/\s*>$/.test(opening[0])) return opening[0].length
  // Balanced raw HTML may contain blank lines. CommonMark normally ends an
  // HTML block at a blank line and would reinterpret its literal contents.
  let depth = 0
  for (const match of source.matchAll(htmlTag)) {
    if (match[1]?.toLowerCase() !== name) continue
    if (/\/\s*>$/.test(match[0])) continue
    depth += match[0].startsWith('</') ? -1 : 1
    if (depth === 0) return match.index + match[0].length
  }
  return 0
}

function protectHtmlIslands(source) {
  let prefix = 'jmsrawhtmlisland'
  while (source.includes(prefix)) prefix += 'x'
  const islands = []
  let text = ''
  let unprotected = ''
  let cursor = 0
  for (const match of source.matchAll(htmlTag)) {
    if (match.index < cursor || match[0].startsWith('</')) continue
    // Plain wrappers have no Markdown equivalent, but their children do.
    // Let Turndown unwrap these instead of retaining the whole document.
    if (/^<(?:div|span)\s*>$/i.test(match[0])) continue
    if (
      /^<a\b/i.test(match[0]) &&
      /\bhref\s*=/i.test(match[0]) &&
      !/{%\s*(?:if|elif|else|for)\b/.test(match[0])
    ) {
      continue
    }
    const comment = match[0].startsWith('<!--')
    const remaining = source.slice(match.index)
    const length = comment ? match[0].length : rawHtmlEnd(remaining)
    if (!length) continue
    const marker = `${prefix}${islands.length}end`
    islands.push([marker, source.slice(match.index, match.index + length)])
    const block =
      htmlBlockTags.has(match[1]?.toLowerCase()) ||
      (comment && !source.slice(source.lastIndexOf('\n', match.index - 1) + 1, match.index).trim())
    const preceding = source.slice(cursor, match.index)
    unprotected += preceding
    text += preceding + (block ? blockMarker(marker) : marker)
    cursor = match.index + length
  }
  text += source.slice(cursor)
  unprotected += source.slice(cursor)
  return {
    text,
    onlyHtml: islands.length > 0 && !unprotected.trim(),
    restore(value) {
      for (const [marker, island] of islands) {
        value = value.replaceAll(marker, () => island)
      }
      return value
    }
  }
}

markdown.block.ruler.before(
  'html_block',
  'template_raw_html',
  (state, startLine, endLine, silent) => {
    if (state.sCount[startLine] - state.blkIndent >= 4) return false
    const start = state.bMarks[startLine] + state.tShift[startLine]
    const length = rawHtmlEnd(state.src.slice(start))
    if (!length) return false
    if (silent) return true
    let nextLine = startLine + 1
    while (nextLine < endLine && state.bMarks[nextLine] < start + length) nextLine++
    const token = state.push('html_block', '', 0)
    token.map = [startLine, nextLine]
    token.content = state.getLines(startLine, nextLine, state.blkIndent, true)
    state.line = nextLine
    return true
  }
)
markdown.inline.ruler.before('html_inline', 'template_raw_html', (state, silent) => {
  if (state.src[state.pos] !== '<') return false
  const length = rawHtmlEnd(state.src.slice(state.pos))
  if (!length) return false
  if (!silent) {
    const token = state.push('html_inline', '', 0)
    token.content = state.src.slice(state.pos, state.pos + length)
  }
  state.pos += length
  return true
})

export function renderTemplateHtml(source, format = 'html') {
  if (format !== 'markdown') return source
  const protectedSource = protectTemplateTokens(source, { standaloneComments: true })
  return protectedSource.restore(markdown.render(protectedSource.text))
}

export function convertTemplateFormat(source, from, to) {
  if (from === to || !source) return source
  if (to === 'html') return renderTemplateHtml(source, from)
  // Full HTML documents retain their head/style envelope. For fragments,
  // preserve only non-convertible subtrees, not all their surrounding content.
  if (/<!doctype\b|<(?:html|head|body)\b|<!--\[if\b/i.test(source)) return source
  const islands = protectHtmlIslands(source)
  if (islands.onlyHtml) return source
  const protectedSource = protectTemplateTokens(islands.text, { standaloneBlocks: true })
  return islands.restore(protectedSource.restore(turndown.turndown(protectedSource.text)))
}
