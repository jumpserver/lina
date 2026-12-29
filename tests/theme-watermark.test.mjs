import assert from 'node:assert/strict'
import { register } from 'node:module'
import test from 'node:test'

register('./theme-alias-hook.mjs', import.meta.url)

const { adaptWatermarkColor, WATERMARK_GLOBAL_ALPHA } =
  await import('../src/utils/theme/watermark.js')
const { contrastRatio, darkThemeConfig } = await import('../src/utils/theme/palette.js')

const panel = darkThemeConfig['--panel-background-color']

function painted(color, background) {
  const [r, g, b, a] = color.match(/[\d.]+/g).map(Number)
  const alpha = (a ?? 1) * WATERMARK_GLOBAL_ALPHA
  const bg = [1, 3, 5].map((i) => Number.parseInt(background.slice(i, i + 2), 16))
  return (
    '#' +
    [r, g, b]
      .map((c, i) =>
        Math.round(c * alpha + bg[i] * (1 - alpha))
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  )
}

function visibility(color, background) {
  return contrastRatio(painted(color, background), background)
}

test('light mode keeps the configured watermark colour', () => {
  assert.equal(adaptWatermarkColor('rgba(184, 184, 184, 0.8)', 'light'), 'rgba(184, 184, 184, 0.8)')
})

test('light mode raises faint colours to the visibility floor', () => {
  const adapted = adaptWatermarkColor('rgba(184, 184, 184, 0.3)', 'light')
  assert.match(adapted, /^rgba\(184, 184, 184, 0\.\d+\)$/)
  assert.ok(visibility(adapted, '#ffffff') >= 1.49)
  assert.ok(visibility('rgba(184, 184, 184, 0.3)', '#ffffff') < 1.5)
})

test('dark mode watermark is as subtle on the dark panel as on white', () => {
  for (const configured of [
    'rgba(184, 184, 184, 0.8)',
    'rgba(184,184,184,0.3)',
    'rgb(204, 204, 204)',
    'rgba(255, 0, 0, 0.4)'
  ]) {
    const adapted = adaptWatermarkColor(configured, 'dark')
    const light = visibility(adaptWatermarkColor(configured, 'light'), '#ffffff')
    const dark = visibility(adapted, panel)
    assert.ok(Math.abs(dark - light) < 0.05, `${configured} -> ${adapted}: ${light} vs ${dark}`)
  }
})

test('the default watermark is far less prominent in dark mode than before', () => {
  const configured = 'rgba(184, 184, 184, 0.8)'
  const adapted = adaptWatermarkColor(configured, 'dark')

  assert.match(adapted, /^rgba\(184, 184, 184, 0\.\d+\)$/)
  assert.ok(visibility(adapted, panel) < visibility(configured, panel) / 1.5)
})

test('a dark configured colour is inverted instead of disappearing', () => {
  const adapted = adaptWatermarkColor('rgba(0, 0, 0, 0.15)', 'dark')
  assert.match(adapted, /^rgba\(255, 255, 255, /)
  assert.ok(visibility(adapted, panel) > 1.05)

  const sameAsPanel = adaptWatermarkColor(panel, 'dark')
  assert.ok(visibility(sameAsPanel, panel) > 1.05)
})

test('white and near-white colours are darkened instead of disappearing', () => {
  for (const configured of ['#ffffff', '#fafafa', 'rgba(252, 252, 252, 0.6)']) {
    const light = adaptWatermarkColor(configured, 'light')
    const dark = adaptWatermarkColor(configured, 'dark')
    assert.ok(visibility(light, '#ffffff') >= 1.49, `${configured} light -> ${light}`)
    assert.ok(visibility(dark, panel) >= 1.49, `${configured} dark -> ${dark}`)
    assert.ok(
      Number((dark.match(/,\s*([\d.]+)\)$/) || [])[1]) > 0,
      `${configured} dark should stay visible -> ${dark}`
    )
  }
})

test('unknown colour formats pass through untouched', () => {
  assert.equal(adaptWatermarkColor('red', 'dark'), 'red')
  assert.equal(adaptWatermarkColor('', 'dark'), '')
  assert.equal(adaptWatermarkColor(undefined, 'dark'), undefined)
})
