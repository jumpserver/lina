const templateTokens =
  /<!--[^]*?-->|{%\s*verbatim(?:\s+\w+)?\s*%}[\s\S]*?{%\s*endverbatim(?:\s+\w+)?\s*%}|{{[\s\S]*?}}|{%[\s\S]*?%}|{#[\s\S]*?#}/g
const openingTag = /<([a-z][\w:-]*)(\s(?:[^"'<>]|"[^"]*"|'[^']*')*?)?(\/?)>/gi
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
const optionalEndTags = new Set([
  'html',
  'head',
  'body',
  'li',
  'dt',
  'dd',
  'p',
  'rt',
  'rp',
  'optgroup',
  'option',
  'colgroup',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'td',
  'th'
])
let formatterPromise

function loadFormatter() {
  if (!formatterPromise) {
    formatterPromise = Promise.all([
      import('prettier/standalone'),
      import('prettier/plugins/html'),
      import('prettier/plugins/markdown')
    ]).catch((error) => {
      formatterPromise = null
      throw error
    })
  }
  return formatterPromise
}

function transform(source, expression, replacer) {
  const replacements = []
  let difference = 0
  const text = source.replace(expression, (...args) => {
    const original = args[0]
    const start = args.at(-2)
    const replacement = replacer(...args)
    if (replacement === original) return replacement
    replacements.push({
      start: start + difference,
      end: start + difference + replacement.length,
      originalStart: start,
      originalLength: original.length
    })
    difference += replacement.length - original.length
    return replacement
  })
  return {
    text,
    originalOffset(offset) {
      let shift = 0
      for (const item of replacements) {
        if (offset < item.start) break
        if (offset < item.end) return item.originalStart
        shift += item.end - item.start - item.originalLength
      }
      return offset - shift
    }
  }
}

function protectSource(source) {
  let prefix = 'jmsfmt'
  while (source.includes(prefix)) prefix += 'x'
  const tokens = []
  const attributes = []
  const protectedTokens = transform(source, templateTokens, (token) => {
    const marker = `${prefix}${tokens.length}end`
    tokens.push([marker, token])
    return token.startsWith('<!--') ? `<!--${marker}-->` : marker
  })
  // Shield the complete attribute segment, not just its template expressions:
  // formatters must not split conditional attributes or quote their markers.
  const protectedAttributes = transform(
    protectedTokens.text,
    openingTag,
    (tag, name, attrs = '', closing) => {
      if (!attrs.includes(prefix)) return tag
      const marker = `data-${prefix}attribute${attributes.length}`
      attributes.push([marker, attrs])
      return `<${name} ${marker}=""${closing}>`
    }
  )
  return {
    text: protectedAttributes.text,
    originalOffset(offset) {
      return protectedTokens.originalOffset(protectedAttributes.originalOffset(offset))
    },
    restore(formatted) {
      for (const [marker, attrs] of attributes) {
        const expression = new RegExp(`\\s+${marker}=(?:""|'')`, 'g')
        if (Array.from(formatted.matchAll(expression)).length !== 1) {
          throw new Error('Unable to preserve template attributes')
        }
        formatted = formatted.replace(expression, () => attrs)
      }
      for (const [marker, token] of tokens) {
        if (formatted.split(marker).length !== 2) {
          throw new Error('Unable to preserve template expressions')
        }
        formatted = token.startsWith('<!--')
          ? formatted.replace(`<!--${marker}-->`, () => token)
          : formatted.replace(marker, () => token)
      }
      return formatted
    }
  }
}

function positionAt(source, offset) {
  const before = source.slice(0, offset).split('\n')
  return { line: before.length, column: before.at(-1).length + 1 }
}

function offsetAt(source, position) {
  if (!position) return 0
  const lines = source.split('\n')
  let offset = 0
  for (let line = 1; line < position.line; line++) offset += (lines[line - 1]?.length || 0) + 1
  return offset + Math.max(0, (position.column || 1) - 1)
}

function sourceError(reason, source, offset = 0) {
  const { line, column } = positionAt(source, offset)
  const error = new Error(`${reason} (${line}:${column})`)
  Object.assign(error, {
    code: 'TEMPLATE_SOURCE_INVALID',
    reason,
    line,
    column,
    loc: { start: { line, column } }
  })
  return error
}

function validateHtml(text, plugin, source, protectedSource) {
  let ast
  try {
    ast = plugin.parsers.html.parse(text, { htmlWhitespaceSensitivity: 'strict' })
  } catch (error) {
    const offset = protectedSource.originalOffset(offsetAt(text, error.loc?.start))
    throw sourceError(error.message.replace(/ \(\d+:\d+\)$/, ''), source, offset)
  }
  const visit = (node) => {
    if (node.name && node.startSourceSpan && !node.endSourceSpan) {
      const name = node.name.toLowerCase()
      const start = node.startSourceSpan.start.offset
      const opening = text.slice(start, node.startSourceSpan.end.offset)
      if (!voidTags.has(name) && !optionalEndTags.has(name) && !/\/\s*>$/.test(opening)) {
        const error = sourceError(
          `Unclosed tag "${name}"`,
          source,
          protectedSource.originalOffset(start)
        )
        Object.assign(error, { tag: name, reasonKey: 'TemplateEditor.UnclosedTag' })
        throw error
      }
    }
    node.children?.forEach(visit)
  }
  visit(ast)
}

function validatePrepared(source, format, protectedSource, htmlPlugin, markdownPlugin) {
  if (format === 'html') {
    validateHtml(protectedSource.text, htmlPlugin, source, protectedSource)
    return
  }
  // Markdown itself is permissive. Validate only its actual HTML nodes, while
  // retaining their offsets; fenced/inline code examples are deliberately ignored.
  const ast = markdownPlugin.parsers.markdown.parse(protectedSource.text)
  const fragments = []
  const visit = (node) => {
    if (node.type === 'html') fragments.push(node.position)
    node.children?.forEach(visit)
  }
  visit(ast)
  if (fragments.length) {
    let html = ''
    let offset = 0
    for (const { start, end } of fragments) {
      html += protectedSource.text.slice(offset, start.offset).replace(/[^\r\n]/g, ' ')
      html += protectedSource.text.slice(start.offset, end.offset)
      offset = end.offset
    }
    validateHtml(html, htmlPlugin, source, protectedSource)
  }
}

function prepare(source, format) {
  if (typeof source !== 'string' || !['html', 'markdown'].includes(format)) {
    throw sourceError('Unsupported template source or format', '')
  }
  return protectSource(source)
}

export async function validateTemplateSource(source, format = 'html') {
  const protectedSource = prepare(source, format)
  const [, htmlPlugin, markdownPlugin] = await loadFormatter()
  validatePrepared(source, format, protectedSource, htmlPlugin, markdownPlugin)
}

export async function formatTemplateSource(source, format = 'html') {
  const protectedSource = prepare(source, format)
  const [prettier, htmlPlugin, markdownPlugin] = await loadFormatter()
  validatePrepared(source, format, protectedSource, htmlPlugin, markdownPlugin)
  try {
    const formatted = await prettier.format(protectedSource.text, {
      parser: format,
      plugins: [htmlPlugin, markdownPlugin],
      tabWidth: 2,
      useTabs: false,
      htmlWhitespaceSensitivity: 'css',
      bracketSameLine: true,
      proseWrap: 'preserve',
      embeddedLanguageFormatting: 'off',
      endOfLine: 'auto'
    })
    return protectedSource.restore(formatted)
  } catch (error) {
    if (error.code === 'TEMPLATE_SOURCE_INVALID') throw error
    const offset = protectedSource.originalOffset(offsetAt(protectedSource.text, error.loc?.start))
    throw sourceError(error.message, source, offset)
  }
}
