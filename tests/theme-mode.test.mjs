import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { register } from 'node:module'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

register('./theme-alias-hook.mjs', import.meta.url)

const { getStoredThemeMode, setStoredThemeMode, resolveThemeMode } =
  await import('../src/utils/theme/mode.js')
const { darkThemeConfig, resolveThemeColors } = await import('../src/utils/theme/palette.js')
const { mix } = await import('../src/utils/theme/mix.js')
const { changeThemeColors } = await import('../src/utils/theme/index.js')

function withStorage(storage, run) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: storage
  })
  try {
    return run()
  } finally {
    if (descriptor) {
      Object.defineProperty(globalThis, 'localStorage', descriptor)
    } else {
      delete globalThis.localStorage
    }
  }
}

function createStorage(initial = {}) {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
    key: (index) => [...data.keys()][index] ?? null,
    get length() {
      return data.size
    }
  }
}

function createDocumentStub() {
  const variables = new Map()
  const styleTag = { innerText: '' }
  return {
    variables,
    documentElement: {
      style: {
        setProperty: (key, value) => variables.set(key, value),
        removeProperty: (key) => variables.delete(key),
        getPropertyValue: (key) => variables.get(key) || ''
      }
    },
    getElementById: () => styleTag,
    createElement: () => styleTag,
    head: { appendChild() {} }
  }
}

function withDocument(run) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'document')
  const stub = createDocumentStub()
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    writable: true,
    value: stub
  })
  try {
    run(stub)
  } finally {
    if (descriptor) {
      Object.defineProperty(globalThis, 'document', descriptor)
    } else {
      delete globalThis.document
    }
  }
}

test('a brand-new browser defaults to light and records it', () => {
  const storage = createStorage()
  const mode = withStorage(storage, getStoredThemeMode)

  assert.equal(mode, 'light')
  assert.equal(storage.data.get('theme'), 'light')
})

test('an upgraded deployment keeps the light interface', () => {
  const storage = createStorage({ themeColors: '{}' })

  assert.equal(withStorage(storage, getStoredThemeMode), 'light')
})

test('each saved mode is preserved', () => {
  for (const mode of ['light', 'dark', 'auto']) {
    const storage = createStorage({ theme: mode, themeColors: '{}' })
    assert.equal(withStorage(storage, getStoredThemeMode), mode)
  }
})

test('blocked storage falls back to light instead of throwing', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new Error('SecurityError')
    }
  })

  try {
    assert.equal(getStoredThemeMode(), 'light')
    assert.doesNotThrow(() => setStoredThemeMode('dark'))
  } finally {
    if (descriptor) {
      Object.defineProperty(globalThis, 'localStorage', descriptor)
    } else {
      delete globalThis.localStorage
    }
  }
})

test('storage methods that throw are handled', () => {
  const blocked = {
    getItem() {
      throw new Error('SecurityError')
    },
    setItem() {
      throw new Error('SecurityError')
    },
    get length() {
      throw new Error('SecurityError')
    }
  }

  assert.equal(withStorage(blocked, getStoredThemeMode), 'light')
})

test('invalid modes fall back to light', () => {
  const storage = createStorage({ theme: 'invalid' })
  assert.equal(withStorage(storage, getStoredThemeMode), 'light')
  assert.equal(storage.data.get('theme'), 'light')
  assert.equal(resolveThemeMode(undefined), 'light')
  assert.equal(resolveThemeMode('invalid'), 'light')
})

test('first paint matches the stored choice and defaults to light even on a dark system', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8')
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1]

  for (const [stored, systemDark, expectedMode, expectedDark, blocked] of [
    [undefined, true, 'light', false],
    ['invalid', true, 'light', false],
    ['light', true, 'light', false],
    ['dark', false, 'dark', true],
    ['auto', true, 'auto', true],
    ['auto', false, 'auto', false],
    [undefined, true, 'light', false, true]
  ]) {
    const storage = blocked
      ? {
          getItem() {
            throw new Error('SecurityError')
          }
        }
      : createStorage(stored ? { theme: stored } : {})
    const root = {
      dataset: {},
      style: {},
      classList: {
        toggle: (_, dark) => {
          root.dark = dark
        }
      }
    }
    const meta = {
      setAttribute: (_, value) => {
        meta.content = value
      }
    }
    runInNewContext(script, {
      localStorage: storage,
      window: { matchMedia: () => ({ matches: systemDark }) },
      document: { documentElement: root, querySelector: () => meta }
    })
    assert.equal(root.dark, expectedDark)
    assert.equal(root.dataset.theme, expectedDark ? 'dark' : 'light')
    assert.equal(root.style.colorScheme, expectedDark ? 'dark' : 'light')
    assert.equal(meta.content, expectedMode === 'auto' ? 'light dark' : expectedMode)
    assert.equal(withStorage(storage, getStoredThemeMode), expectedMode)
  }
})

test('light mode keeps every deployment colour', () => {
  const resolved = resolveThemeColors(
    { '--color-primary': '#148f76', '--page-background-color': '#fafafa' },
    'light'
  )

  assert.equal(resolved['--color-primary'], '#148f76')
  assert.equal(resolved['--page-background-color'], '#fafafa')
})

test('dark mode keeps brand colours and darkens a custom banner once', () => {
  const resolved = resolveThemeColors(
    {
      '--color-primary': '#148f76',
      '--page-background-color': '#fafafa',
      '--banner-bg': '#148f76'
    },
    'dark'
  )

  assert.equal(resolved['--color-primary'], '#148f76')
  assert.equal(resolved['--page-background-color'], darkThemeConfig['--page-background-color'])
  assert.equal(resolved['--banner-bg'], mix('000000', '148f76', 55))
})

test('applying the theme resolves the palette exactly once', () => {
  withDocument(({ variables }) => {
    changeThemeColors({}, 'dark')

    // Resolving twice used to darken the default dark banner to #071a16.
    assert.equal(variables.get('--banner-bg'), darkThemeConfig['--banner-bg'])
    assert.equal(variables.get('--el-color-primary'), darkThemeConfig['--color-primary'])
  })
})

test('switching from a light theme drops its extended menu variables', () => {
  withDocument(({ variables }) => {
    changeThemeColors({ '--menu-hover-bg': '#ececec', '--menu-border': '#dddddd' }, 'light')
    assert.equal(variables.get('--menu-hover-bg'), '#ececec')

    changeThemeColors({}, 'dark')

    assert.equal(variables.has('--menu-hover-bg'), false)
    assert.equal(variables.has('--menu-border'), false)
  })
})

test('mix interpolates between two hex colours', () => {
  assert.equal(mix('ffffff', '000000', 100), '#ffffff')
  assert.equal(mix('000000', 'ffffff', 0), '#ffffff')
  assert.equal(mix('000000', 'ffffff', 50), '#7f7f7f')
})
