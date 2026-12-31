import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import createViteConfig from '../vite.config.js'

test('main.js imports normalize.css statically before Element Plus and global styles', async () => {
  const mainSource = await readFile(new URL('../src/main.js', import.meta.url), 'utf8')
  const normalizeIdx = mainSource.indexOf("import 'normalize.css/normalize.css'")
  const elementPlusIdx = mainSource.indexOf("import 'element-plus/dist/index.css'")
  const globalCssIdx = mainSource.indexOf("import '@/styles/index.scss'")
  const loadSansIdx = mainSource.indexOf("import '@/styles/fonts/loadSans'")

  assert.ok(normalizeIdx >= 0, 'normalize.css must be statically imported in main.js')
  assert.ok(elementPlusIdx > normalizeIdx, 'normalize.css must precede element-plus/dist/index.css')
  assert.ok(globalCssIdx > elementPlusIdx, 'element-plus/dist/index.css must precede index.scss')
  assert.ok(loadSansIdx >= 0, 'loadSans must remain statically imported in main.js')
})

test('loadSans.js statically imports only needed non-italic Open Sans weights without duplicates', async () => {
  const source = await readFile(new URL('../src/styles/fonts/loadSans.js', import.meta.url), 'utf8')
  const imports = [...source.matchAll(/^import\s+['"]([^'"]+)['"]\s*$/gm)].map((m) => m[1])

  assert.equal(/\bimport\s*\(/.test(source), false, 'loadSans.js should not use dynamic import()')
  assert.deepEqual(imports, [
    '@fontsource/open-sans/300.css',
    '@fontsource/open-sans/400.css',
    '@fontsource/open-sans/500.css',
    '@fontsource/open-sans/600.css',
    '@fontsource/open-sans/700.css'
  ])
})

test('vite build.assetsInlineLimit keeps font files external without affecting other assets', () => {
  const config = createViteConfig({ command: 'build', mode: 'production' })
  const inlineLimit = config.build.assetsInlineLimit

  assert.equal(typeof inlineLimit, 'function')
  for (const fontFile of [
    'open-sans-greek-ext-400-normal.woff2',
    'open-sans-greek-ext-400-normal.woff',
    'font.ttf',
    'font.otf',
    'font.eot'
  ]) {
    assert.equal(inlineLimit(fontFile, Buffer.alloc(1024)), false, `${fontFile} must not inline`)
  }
  assert.equal(inlineLimit('icon.svg', Buffer.alloc(512)), undefined)
  assert.equal(inlineLimit('logo.png', Buffer.alloc(512)), undefined)
})
