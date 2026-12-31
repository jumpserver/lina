import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { register } from 'node:module'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { parse } from '@vue/compiler-sfc'
import { Compartment, EditorState } from '@codemirror/state'
import { basicSetup, EditorView } from 'codemirror'
import {
  HighlightStyle,
  StreamLanguage,
  defaultHighlightStyle,
  highlightingFor,
  syntaxHighlighting
} from '@codemirror/language'
import { shell } from '@codemirror/legacy-modes/mode/shell'
import { powerShell } from '@codemirror/legacy-modes/mode/powershell'
import { python } from '@codemirror/legacy-modes/mode/python'
import { yaml } from '@codemirror/legacy-modes/mode/yaml'
import { ruby } from '@codemirror/legacy-modes/mode/ruby'

register('./theme-alias-hook.mjs', import.meta.url)

const { colorToRgba } = await import('../src/utils/theme/color.js')
const { contrastRatio, ensureContrast } = await import('../src/utils/theme/palette.js')

const quickJobTermSource = await readFile(
  new URL('../src/views/ops/Adhoc/components/QuickJobTerm.vue', import.meta.url),
  'utf8'
)
const assetDialogSource = await readFile(
  new URL('../src/components/Apps/AssetSelect/dialog.vue', import.meta.url),
  'utf8'
)
const confirmDialogSource = await readFile(
  new URL('../src/views/ops/Adhoc/components/ConfirmRunAssetsDialog.vue', import.meta.url),
  'utf8'
)
const codeEditorSource = await readFile(
  new URL('../src/components/Form/FormFields/CodeEditor.vue', import.meta.url),
  'utf8'
)

function stripImports(script) {
  return script.replace(/^import[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*$/gm, '')
}

function stripCssComments(styles) {
  return styles.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
}

function findMatchingBrace(text, openIndex) {
  let depth = 0
  let quote = null
  for (let i = openIndex; i < text.length; i++) {
    const ch = text[i]
    if (quote) {
      if (ch === '\\') i++
      else if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
    } else if (ch === '{') {
      depth++
    } else if (ch === '}') {
      depth--
      if (depth === 0) return i
    }
  }
  return -1
}

function extractRuleBody(styles, targetSelector) {
  const clean = stripCssComments(styles)
  const escaped = targetSelector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`(?:^|[}\\s;,])(${escaped})(?=\\s*[,{])`, 'g')
  const matches = []
  let match
  while ((match = re.exec(clean)) !== null) {
    const openIndex = clean.indexOf('{', match.index + match[0].length)
    if (openIndex === -1) continue
    const between = clean.slice(match.index + match[0].length, openIndex)
    if (/[};]/.test(between)) continue
    const closeIndex = findMatchingBrace(clean, openIndex)
    if (closeIndex !== -1) {
      matches.push(clean.slice(openIndex + 1, closeIndex))
    }
  }
  return matches.join('\n')
}

function blendHex(fg, alpha, bg) {
  const parseHex = (h) => [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16))
  const f = parseHex(fg)
  const b = parseHex(bg)
  return (
    '#' +
    [0, 1, 2]
      .map((i) =>
        Math.round(f[i] * alpha + b[i] * (1 - alpha))
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  )
}

function loadQuickJobTermComponent(cssVars) {
  const { descriptor } = parse(quickJobTermSource)
  const script = stripImports(descriptor.script.content).replace('export default', 'component =')

  class FakeTerminal {
    constructor(options) {
      this.options = options
      this.addons = []
    }
    loadAddon(addon) {
      this.addons.push(addon)
    }
    open(container) {
      this.container = container
    }
    scrollToBottom() {}
    onScroll() {}
    dispose() {}
  }

  class FakeFitAddon {
    fit() {}
  }

  const sandbox = {
    component: null,
    markRaw: (v) => v,
    downloadText: () => {},
    ResizeObserver: class {
      observe(target) {
        this.target = target
      }
      disconnect() {
        this.target = null
      }
    },
    Terminal: FakeTerminal,
    FitAddon: FakeFitAddon,
    colorToRgba,
    getCssVar: (name, fallback = '') => cssVars.get(name) || fallback
  }
  runInNewContext(script, sandbox)
  return sandbox.component
}

function loadCodeEditorModule() {
  const { descriptor } = parse(codeEditorSource)
  const script =
    stripImports(descriptor.script.content).replace('export default', 'component =') +
    '\nexported = { darkHighlightStyle: DARK_HIGHLIGHT_STYLE, darkSyntaxColorMap: DARK_SYNTAX_COLOR_MAP };'

  const sandbox = {
    component: null,
    exported: null,
    markRaw: (v) => v,
    Codemirror: {},
    basicSetup,
    EditorView,
    HighlightStyle,
    StreamLanguage,
    defaultHighlightStyle,
    syntaxHighlighting,
    shell,
    powerShell,
    python,
    yaml,
    ruby,
    ensureContrast
  }
  runInNewContext(script, sandbox)
  return {
    component: sandbox.component,
    ...sandbox.exported
  }
}

test('QuickJobTerm initializes and updates xterm theme from CSS variables on dark mode switch', () => {
  const cssVars = new Map([
    ['--panel-background-color', '#1d1e1f'],
    ['--color-text-primary', '#e5eaf3']
  ])
  const component = loadQuickJobTermComponent(cssVars)
  const instance = {
    $tc: (key) => key,
    $store: { getters: { resolvedTheme: 'dark' } },
    $refs: { terminal: {} },
    xtermConfig: {},
    executionInfo: {},
    selectAssets: []
  }
  Object.assign(instance, component.data.call(instance))
  for (const [name, fn] of Object.entries(component.methods)) {
    instance[name] = fn.bind(instance)
  }

  assert.equal(instance.xterm.options.theme.background, '#1d1e1f')
  assert.equal(instance.xterm.options.theme.foreground, '#e5eaf3')
  assert.equal(instance.xterm.options.theme.selectionBackground, colorToRgba('#e5eaf3', 0.18))

  component.mounted.call(instance)
  assert.equal(instance.resizeObserver.target, instance.$refs.terminal)
  assert.equal(component.computed.resolvedTheme.call(instance), 'dark')

  cssVars.set('--panel-background-color', '#ffffff')
  cssVars.set('--color-text-primary', '#292827')
  instance.$store.getters.resolvedTheme = 'light'
  component.watch.resolvedTheme.call(instance)

  assert.equal(instance.xterm.options.theme.background, '#ffffff')
  assert.equal(instance.xterm.options.theme.foreground, '#292827')
  assert.equal(instance.xterm.options.theme.selectionBackground, colorToRgba('#292827', 0.18))
  assert.equal(
    instance.xterm.options.theme.selectionInactiveBackground,
    colorToRgba('#292827', 0.18)
  )
  component.beforeUnmount.call(instance)
  assert.equal(instance.resizeObserver.target, null)
})

test('CodeEditor toggles darkTheme and active highlighter across light -> dark -> light with readable contrast', () => {
  const originalSpecsSnapshot = defaultHighlightStyle.specs.map((spec) => spec.color)
  const { component, darkHighlightStyle, darkSyntaxColorMap } = loadCodeEditorModule()
  const instance = {
    options: { mode: 'shell' },
    $store: { getters: { resolvedTheme: 'light' } }
  }
  Object.defineProperties(instance, {
    iOptions: { get: () => component.computed.iOptions.call(instance) },
    isDarkTheme: { get: () => component.computed.isDarkTheme.call(instance) }
  })

  const keywordTag = defaultHighlightStyle.specs.find((spec) => spec.color === '#708')?.tag
  assert.ok(keywordTag, 'Expected keyword tag in defaultHighlightStyle')
  const lightClass = highlightingFor(
    EditorState.create({ extensions: [syntaxHighlighting(defaultHighlightStyle)] }),
    [keywordTag]
  )
  const darkClass = highlightingFor(
    EditorState.create({ extensions: [syntaxHighlighting(darkHighlightStyle)] }),
    [keywordTag]
  )
  assert.ok(lightClass && darkClass && lightClass !== darkClass)

  const compartment = new Compartment()
  let state = EditorState.create({
    doc: 'echo "hello world"\n# comment\nif [ -f /etc/hosts ]; then true; fi',
    extensions: compartment.of(component.computed.extensions.call(instance))
  })
  assert.equal(state.facet(EditorView.darkTheme), false)
  assert.equal(highlightingFor(state, [keywordTag]), lightClass)

  instance.$store.getters.resolvedTheme = 'dark'
  state = state.update({
    effects: compartment.reconfigure(component.computed.extensions.call(instance))
  }).state
  assert.equal(state.facet(EditorView.darkTheme), true)
  assert.equal(highlightingFor(state, [keywordTag]), darkClass)

  instance.$store.getters.resolvedTheme = 'light'
  state = state.update({
    effects: compartment.reconfigure(component.computed.extensions.call(instance))
  }).state
  assert.equal(state.facet(EditorView.darkTheme), false)
  assert.equal(highlightingFor(state, [keywordTag]), lightClass)

  assert.deepEqual(
    defaultHighlightStyle.specs.map((spec) => spec.color),
    originalSpecsSnapshot
  )
  for (const color of originalSpecsSnapshot.filter(Boolean)) {
    assert.ok(
      Object.prototype.hasOwnProperty.call(darkSyntaxColorMap, color),
      `Missing dark syntax mapping for defaultHighlightStyle color ${color}`
    )
  }

  const surfaces = {
    editorBg: '#141414',
    selection: blendHex('#1ab394', 0.24, '#141414'),
    searchMatch: blendHex('#e6a23c', 0.18, '#141414'),
    searchMatchSelected: '#46361e'
  }
  const coloredSpecs = darkHighlightStyle.specs.filter((spec) => Boolean(spec.color))
  assert.ok(coloredSpecs.length > 0)
  for (const spec of coloredSpecs) {
    for (const [surfaceName, bg] of Object.entries(surfaces)) {
      const ratio = contrastRatio(spec.color, bg)
      assert.ok(
        ratio >= 4.5,
        `Expected ${spec.color} on ${surfaceName} (${bg}) >= 4.5:1, got ${ratio.toFixed(2)}:1`
      )
    }
  }
})

test('QuickJobTerm, AssetSelect dialog, ConfirmRunAssetsDialog, and CodeEditor use theme-safe style rules', () => {
  const quickJobTermStyles = parse(quickJobTermSource)
    .descriptor.styles.map((block) => block.content)
    .join('\n')
  const xtermBody = extractRuleBody(quickJobTermStyles, '.xterm')
  assert.match(xtermBody, /background-color:\s*var\(--panel-background-color,\s*#fff\)/)
  assert.doesNotMatch(
    stripCssComments(quickJobTermStyles),
    /background-color:\s*#(?:fff|ffffff)\b/i
  )

  const assetDialogStyles = parse(assetDialogSource)
    .descriptor.styles.map((block) => block.content)
    .join('\n')
  const triggerBody = extractRuleBody(assetDialogStyles, '.asset-selected-items__trigger')
  assert.match(triggerBody, /background-color:\s*var\(--el-bg-color,\s*#fff\)/)
  assert.match(triggerBody, /background-color:\s*var\(--el-fill-color-light\)/)
  assert.doesNotMatch(triggerBody, /background(?:-color)?:\s*#(?:fff|ffffff)\b/i)
  assert.doesNotMatch(triggerBody, /rgba\(0,\s*0,\s*0,\s*0\.05\)/)

  const selectedItemsBody = extractRuleBody(assetDialogStyles, '.asset-selected-items')
  assert.match(
    selectedItemsBody,
    /background:\s*var\(--el-bg-color-overlay,\s*var\(--el-bg-color\)\)/
  )

  const confirmDialogStyles = parse(confirmDialogSource)
    .descriptor.styles.map((block) => block.content)
    .join('\n')
  const cleanConfirmStyles = stripCssComments(confirmDialogStyles)
  assert.match(cleanConfirmStyles, /background:\s*var\(--el-fill-color-light\)/)
  assert.doesNotMatch(cleanConfirmStyles, /#fbfbfd/i)
  assert.doesNotMatch(cleanConfirmStyles, /#(?:eee|eeeeee)\b/i)

  const codeEditorStyles = parse(codeEditorSource)
    .descriptor.styles.map((block) => block.content)
    .join('\n')
  const cursorBody = extractRuleBody(codeEditorStyles, ':deep(.cm-cursor)')
  assert.match(cursorBody, /border-left-color:\s*var\(--color-text-primary\)/)
  const dropCursorBody = extractRuleBody(codeEditorStyles, ':deep(.cm-dropCursor)')
  assert.match(dropCursorBody, /border-left-color:\s*var\(--color-text-primary\)/)

  const lightSearchSelectedBody = extractRuleBody(
    codeEditorStyles,
    ':deep(.cm-searchMatch-selected)'
  )
  assert.match(lightSearchSelectedBody, /background-color:\s*#fcdebd\b/i)
  assert.match(
    lightSearchSelectedBody,
    /color-mix\(in srgb,\s*var\(--el-color-warning\) 36%,\s*var\(--el-bg-color,\s*#fff\)\)/
  )

  const activeLineGutterBody = extractRuleBody(codeEditorStyles, ':deep(.cm-activeLineGutter)')
  assert.match(activeLineGutterBody, /background:\s*var\(--el-fill-color-lighter\)/)
  assert.doesNotMatch(activeLineGutterBody, /--color-disabled-background/)

  const foldPlaceholderBody = extractRuleBody(codeEditorStyles, ':deep(.cm-foldPlaceholder)')
  assert.match(foldPlaceholderBody, /background:\s*var\(--el-fill-color-light\)/)
  assert.match(foldPlaceholderBody, /border:\s*1px solid var\(--el-border-color\)/)
  assert.match(foldPlaceholderBody, /color:\s*var\(--el-text-color-regular\)/)

  const darkBlock = extractRuleBody(codeEditorStyles, 'html.dark &')
  assert.match(
    extractRuleBody(darkBlock, ':deep(.cm-searchMatch)'),
    /background-color:\s*rgba\(230,\s*162,\s*60,\s*0\.18\)/
  )
  assert.match(
    extractRuleBody(darkBlock, ':deep(.cm-searchMatch-selected)'),
    /background-color:\s*#46361e\b/i
  )
  assert.match(
    extractRuleBody(darkBlock, ':deep(.cm-searchMatch .cm-selectionMatch)'),
    /background-color:\s*transparent/
  )
  assert.match(
    extractRuleBody(darkBlock, ':deep(.cm-editor .cm-selectionBackground)'),
    /background-color:\s*rgba\(26,\s*179,\s*148,\s*0\.24\)/
  )
  assert.match(
    extractRuleBody(
      darkBlock,
      ':deep(.cm-editor.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground)'
    ),
    /background-color:\s*rgba\(26,\s*179,\s*148,\s*0\.24\)/
  )
  assert.match(
    extractRuleBody(darkBlock, ':deep(.cm-selectionMatch)'),
    /background-color:\s*rgba\(26,\s*179,\s*148,\s*0\.12\)/
  )
  assert.doesNotMatch(stripCssComments(codeEditorStyles), /caret-color:/)
})
