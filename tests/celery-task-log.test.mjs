import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { compileFunction } from 'node:vm'
import { compileTemplate, parse } from '@vue/compiler-sfc'
import * as Vue from 'vue'
import { createRenderer, isProxy, isReactive } from 'vue'

// Minimal browser globals required for xterm's UMD bundle to initialize in Node.
const noop = () => {}
const canvasContext = new Proxy(
  {
    measureText: () => ({ width: 8 }),
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    createImageData: () => ({ data: new Uint8ClampedArray(4) }),
    createLinearGradient: () => ({ addColorStop: noop })
  },
  {
    get(target, key) {
      return key in target ? target[key] : noop
    }
  }
)

globalThis.self ??= globalThis
globalThis.window ??= globalThis
globalThis.window.matchMedia ??= () => ({
  matches: false,
  addListener: noop,
  removeListener: noop,
  addEventListener: noop,
  removeEventListener: noop
})
globalThis.window.addEventListener ??= noop
globalThis.window.removeEventListener ??= noop
globalThis.window.devicePixelRatio ??= 1
globalThis.document ??= {
  location: { protocol: 'http:', hostname: 'localhost', port: '' },
  createElement: () => ({
    style: {},
    classList: { add: noop, remove: noop, contains: () => false },
    setAttribute: noop,
    appendChild: noop,
    addEventListener: noop,
    removeEventListener: noop,
    getContext: () => canvasContext
  }),
  documentElement: { style: {} }
}

const { Terminal } = (await import('xterm')).default
const { FitAddon } = (await import('xterm-addon-fit')).default

const sfcSource = await readFile(
  new URL('../src/views/settings/Task/CeleryTaskLog.vue', import.meta.url),
  'utf8'
)
const { descriptor, errors: parseErrors } = parse(sfcSource)
assert.deepEqual(parseErrors, [], 'CeleryTaskLog.vue must parse without SFC errors')

const compiledTemplate = compileTemplate({
  source: descriptor.template.content,
  filename: 'CeleryTaskLog.vue',
  id: 'celery-task-log'
})
assert.deepEqual(compiledTemplate.errors, [], 'CeleryTaskLog.vue template must compile cleanly')

const render = compileFunction(
  compiledTemplate.code
    .replace(/^import\s+\{([^}]+)\}\s+from\s+['"]vue['"]\s*$/gm, (_, bindings) => {
      const destructured = bindings.replace(/\s+as\s+/g, ': ')
      return `const {${destructured}} = Vue`
    })
    .replace(/^export function render\b/m, 'function render') + '\nreturn render',
  ['Vue'],
  { filename: 'CeleryTaskLog.vue?template' }
)(Vue)

const scriptBody = descriptor.script.content
  .replace(/^import[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*$/gm, '')
  .replace(/^import\s+['"][^'"]+['"]\s*;?\s*$/gm, '')
  .replace('export default', 'return')

const buildComponent = compileFunction(
  scriptBody,
  ['Terminal', 'FitAddon', 'WS_PORT', 'WebSocket', 'window', 'document'],
  { filename: 'CeleryTaskLog.vue?script' }
)

function createMockWindow() {
  const listeners = new Map()
  return {
    addEventListener(type, fn) {
      const set = listeners.get(type) || new Set()
      set.add(fn)
      listeners.set(type, set)
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn)
    },
    dispatchEvent(type) {
      for (const fn of listeners.get(type) || []) fn()
    },
    listenerCount(type) {
      return listeners.get(type)?.size || 0
    }
  }
}

function mountCeleryTaskLog({
  params = { id: 'task-123' },
  query = {},
  location = { protocol: 'https:', hostname: 'jms.example.com', port: '8443' }
} = {}) {
  const mockWindow = createMockWindow()
  const mockDocument = { location }
  const createdTerminals = []
  const createdAddons = []
  const createdSockets = []
  const warnings = []
  const errors = []

  // Keep real xterm Terminal & AddonManager internals while stubbing DOM-only open().
  class TestTerminal extends Terminal {
    constructor(options) {
      super(options)
      this.receivedOptions = options
      this.openedContainer = null
      this.scrollToBottomCalls = 0
      this.resetCalls = 0
      this.disposeCalls = 0
      createdTerminals.push(this)
    }

    open(container) {
      this.openedContainer = container
    }

    scrollToBottom() {
      this.scrollToBottomCalls += 1
      super.scrollToBottom()
    }

    reset() {
      this.resetCalls += 1
      super.reset()
    }

    dispose() {
      this.disposeCalls += 1
      super.dispose()
    }
  }

  class TestFitAddon extends FitAddon {
    constructor() {
      super()
      this.fitCalls = 0
      this.disposed = false
      createdAddons.push(this)
    }

    fit() {
      this.fitCalls += 1
    }

    dispose() {
      this.disposed = true
      super.dispose()
    }
  }

  // Plain JS class without Symbol.toStringTag = 'WebSocket' so reactive() would wrap it if placed in data().
  class TestWebSocket {
    constructor(url) {
      this.url = url
      this.sent = []
      this.closed = false
      this.closeCalls = 0
      createdSockets.push(this)
    }

    send(payload) {
      this.sent.push(payload)
    }

    close() {
      this.closed = true
      this.closeCalls += 1
    }
  }

  const component = buildComponent(
    TestTerminal,
    TestFitAddon,
    '8070',
    TestWebSocket,
    mockWindow,
    mockDocument
  )

  const renderer = createRenderer({
    createElement: (tag) => ({ tag, props: {} }),
    createComment: () => ({ comment: true }),
    createText: (text) => ({ text }),
    setText: noop,
    setElementText: noop,
    patchProp(el, key, _prev, next) {
      el.props[key] = next
    },
    insert: noop,
    remove: noop,
    parentNode: () => null,
    nextSibling: () => null
  })

  const app = renderer.createApp({ ...component, render })
  app.config.globalProperties.$route = { params, query }
  app.config.warnHandler = (msg) => warnings.push(msg)
  app.config.errorHandler = (err, _inst, info) => errors.push({ err, info })

  const vm = app.mount({})

  return {
    app,
    vm,
    mockWindow,
    terminal: createdTerminals[0],
    fitAddon: createdAddons[0],
    ws: createdSockets[0],
    warnings,
    errors
  }
}

function flushXterm(xterm) {
  return new Promise((resolve) => xterm.write('', resolve))
}

function readBufferLines(xterm) {
  const buffer = xterm.buffer.active
  const lines = []
  for (let i = 0; i < buffer.length; i++) {
    const line = buffer.getLine(i)?.translateToString(true) ?? ''
    if (line !== '') lines.push(line)
  }
  return lines
}

test('CeleryTaskLog keeps xterm, fitAddon, and ws non-reactive and initializes terminal and WebSocket', () => {
  const { app, vm, mockWindow, terminal, fitAddon, ws, warnings, errors } = mountCeleryTaskLog({
    params: { id: 'abc-42', type: 'ansible' },
    location: { protocol: 'https:', hostname: 'jms.example.com', port: '8443' }
  })

  assert.equal('xterm' in vm.$data, false, 'xterm must not be in reactive $data')
  assert.equal('ws' in vm.$data, false, 'ws must not be in reactive $data')
  assert.equal('fitAddon' in vm.$data, false, 'fitAddon must not be in reactive $data')

  assert.equal(isProxy(vm.xterm), false, 'vm.xterm must not be a Vue Proxy')
  assert.equal(isReactive(vm.xterm), false, 'vm.xterm must not be reactive')
  assert.equal(isProxy(vm.xterm._core), false, 'vm.xterm._core must not be a Vue Proxy')
  assert.equal(
    isProxy(vm.xterm._addonManager),
    false,
    'vm.xterm._addonManager must not be a Vue Proxy'
  )
  assert.equal(isProxy(vm.fitAddon), false, 'vm.fitAddon must not be a Vue Proxy')
  assert.equal(isProxy(vm.ws), false, 'vm.ws must not be a Vue Proxy')
  assert.equal(isReactive(vm.ws), false, 'vm.ws must not be reactive')

  assert.equal(vm.xterm, terminal)
  assert.equal(vm.fitAddon, fitAddon)
  assert.equal(vm.ws, ws)

  assert.equal(terminal.receivedOptions.fontSize, 13)
  assert.equal(terminal.receivedOptions.lineHeight, 1.2)
  assert.equal(terminal.receivedOptions.rightClickSelectsWord, true)
  assert.equal(terminal.receivedOptions.theme.background, '#1f1b1b')
  assert.equal(terminal.openedContainer, vm.$refs.terminal)
  assert.equal(fitAddon.fitCalls, 1)
  assert.equal(terminal.scrollToBottomCalls, 1)
  assert.equal(mockWindow.listenerCount('resize'), 1)

  assert.equal(ws.url, 'wss://jms.example.com:8443/ws/ops/tasks/log/')
  ws.onopen({})
  assert.deepEqual(ws.sent, [JSON.stringify({ task: 'abc-42', type: 'ansible' })])

  app.unmount()
  assert.deepEqual(warnings, [])
  assert.deepEqual(errors, [])
})

test('CeleryTaskLog falls back to query type or celery and uses ws:// over http', () => {
  const fromQuery = mountCeleryTaskLog({
    params: { id: 'task-q' },
    query: { type: 'adhoc' },
    location: { protocol: 'http:', hostname: '127.0.0.1', port: '' }
  })
  assert.equal(fromQuery.ws.url, 'ws://127.0.0.1/ws/ops/tasks/log/')
  fromQuery.ws.onopen({})
  assert.deepEqual(fromQuery.ws.sent, [JSON.stringify({ task: 'task-q', type: 'adhoc' })])
  fromQuery.app.unmount()

  const fallback = mountCeleryTaskLog({
    params: { id: 'task-default' },
    query: {},
    location: { protocol: 'http:', hostname: '127.0.0.1', port: '9528' }
  })
  assert.equal(fallback.ws.url, 'ws://127.0.0.1:9528/ws/ops/tasks/log/')
  fallback.ws.onopen({})
  assert.deepEqual(fallback.ws.sent, [JSON.stringify({ task: 'task-default', type: 'celery' })])
  fallback.app.unmount()
})

test('CeleryTaskLog writes logs via write(), onmessage, and onerror, auto-scrolls, and resets cleanly', async () => {
  const { app, vm, terminal, ws, warnings, errors } = mountCeleryTaskLog()

  vm.write('direct line\r\n')
  ws.onmessage({ data: JSON.stringify({ message: 'ws line 1\r\n' }) })
  ws.onmessage({ data: JSON.stringify({ message: 'ws line 2\r\n' }) })
  ws.onerror(new Error('socket failure'))
  await flushXterm(terminal)

  assert.deepEqual(readBufferLines(terminal), [
    'direct line',
    'ws line 1',
    'ws line 2',
    'Connect websocket server error'
  ])

  // Stream enough lines to overflow the default 24-row viewport and verify viewport tracks bottom.
  for (let i = 0; i < 60; i++) {
    ws.onmessage({ data: JSON.stringify({ message: `stream line ${i}\r\n` }) })
  }
  await flushXterm(terminal)
  assert.ok(terminal.buffer.active.baseY > 0, 'buffer must scroll past the initial viewport')
  assert.equal(
    terminal.buffer.active.viewportY,
    terminal.buffer.active.baseY,
    'viewport must stay anchored at the bottom while streaming logs'
  )

  vm.reset()
  assert.equal(terminal.resetCalls, 1)
  assert.deepEqual(readBufferLines(terminal), [])

  app.unmount()
  assert.deepEqual(warnings, [])
  assert.deepEqual(errors, [])
})

test('CeleryTaskLog refits terminal on window resize and cleans up without throwing on unmount', () => {
  const { app, vm, mockWindow, terminal, fitAddon, ws, warnings, errors } = mountCeleryTaskLog()

  assert.equal(fitAddon.fitCalls, 1)
  mockWindow.dispatchEvent('resize')
  assert.equal(fitAddon.fitCalls, 2)

  // Previously threw "Could not dispose an addon that has not been loaded" because reactive(xterm)
  // caused AddonManager._addons[i] (Proxy) !== loadedAddon (raw) during dispose().
  app.unmount()

  assert.deepEqual(errors, [], 'beforeUnmount must not throw during xterm/addon disposal')
  assert.deepEqual(warnings, [])
  assert.equal(mockWindow.listenerCount('resize'), 0)

  mockWindow.dispatchEvent('resize')
  assert.equal(fitAddon.fitCalls, 2, 'resize after unmount must not invoke fitAddon.fit()')

  assert.equal(ws.onmessage, null)
  assert.equal(ws.onerror, null)
  assert.equal(ws.onopen, null)
  assert.equal(ws.closed, true)
  assert.equal(ws.closeCalls, 1)

  assert.equal(terminal.disposeCalls, 1)
  assert.equal(terminal._isDisposed, true)
  assert.equal(fitAddon.disposed, true)

  assert.equal(vm.ws, null)
  assert.equal(vm.xterm, null)
  assert.equal(vm.fitAddon, null)

  assert.doesNotThrow(() => {
    vm.write('late write')
    vm.reset()
    vm.handleResize()
  })
})
