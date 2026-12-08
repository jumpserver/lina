import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { register } from 'node:module'
import test from 'node:test'

register('./theme-alias-hook.mjs', import.meta.url)

const { LEGACY_STORAGE_KEYS, getStoredThemeMode } = await import('../src/utils/theme/mode.js')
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

test('a brand-new browser follows the system preference and records it', () => {
  const storage = createStorage()
  const mode = withStorage(storage, getStoredThemeMode)

  assert.equal(mode, 'auto')
  assert.equal(storage.data.get('theme'), 'auto')
})

test('an upgraded deployment keeps the light interface', () => {
  const storage = createStorage({ themeColors: '{}' })

  assert.equal(withStorage(storage, getStoredThemeMode), 'light')
})

test('a stored mode always wins over the upgrade heuristic', () => {
  const storage = createStorage({ theme: 'dark', themeColors: '{}' })

  assert.equal(withStorage(storage, getStoredThemeMode), 'dark')
})

test('blocked storage falls back to auto instead of throwing', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new Error('SecurityError')
    }
  })

  try {
    assert.equal(getStoredThemeMode(), 'auto')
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

  assert.equal(withStorage(blocked, getStoredThemeMode), 'auto')
})

test('index.html applies the same upgrade heuristic as the store', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8')

  for (const key of LEGACY_STORAGE_KEYS) {
    assert.ok(html.includes(`'${key}'`), `index.html should check the "${key}" storage key`)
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
