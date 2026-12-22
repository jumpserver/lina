import defaultThemeConfig from '@/styles/default-theme'
import { mix } from './mix'

/**
 * Dark equivalents of the semantic tokens in `styles/default-theme.js`.
 * Values follow Element Plus dark surfaces so cards, poppers and native
 * controls share the same contrast expectations.
 */
export const darkThemeConfig = {
  '--color-primary': '#1ab394',
  '--color-success': '#2793d7',
  '--color-info': '#1c84c6',
  '--color-warning': '#f8ac59',
  '--color-danger': '#ed5565',
  '--color-link': '#4fd1b1',
  '--color-text-primary': '#e5eaf3',
  '--color-text-secondary': '#a3a6ad',
  '--color-icon-primary': '#a3a6ad',
  '--color-border': '#414243',
  '--color-input-border': '#58585b',
  '--color-disabled-background': '#262727',
  '--color-disabled': '#6c6e72',
  '--color-help-text': '#8d9095',
  '--page-background-color': '#141414',
  '--page-content-background-color': '#0f0f10',
  '--panel-background-color': '#1d1e1f',
  '--panel-border-color': '#363637',
  '--banner-bg': '#103b31',
  '--submenu-bg': '#1d1e1f',
  '--menu-bg': '#1d1e1f',
  '--menu-text': '#cfd3dc',
  '--menu-text-active': '#4fd1b1',
  '--menu-hover': '#262727'
}

const brandKeys = [
  '--color-primary',
  '--color-success',
  '--color-info',
  '--color-warning',
  '--color-danger',
  '--color-link'
]

// WCAG AA for normal text. Brand colours are used as link, tab, menu and icon
// foregrounds, so they need text contrast, not just the 3:1 UI minimum.
export const DARK_BRAND_MIN_CONTRAST = 4.5

function parseHex(hexColor) {
  const value = String(hexColor || '')
    .trim()
    .replace('#', '')
  if (/^[0-9a-f]{3}$/i.test(value)) {
    return value
      .split('')
      .map((char) => char + char)
      .join('')
  }
  return /^[0-9a-f]{6}$/i.test(value) ? value : null
}

function darken(hexColor, weight) {
  const value = parseHex(hexColor)
  if (!value) {
    return hexColor
  }
  return mix('000000', value, weight)
}

function hexToRgb(hex) {
  return [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
}

function rgbToHex(rgb) {
  return (
    '#' +
    rgb
      .map((channel) =>
        Math.round(Math.min(1, Math.max(0, channel)) * 255)
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  )
}

function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((c) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  )
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastRatio(color1, color2) {
  const a = parseHex(color1)
  const b = parseHex(color2)
  if (!a || !b) {
    return 1
  }
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

function rgbToHsl([r, g, b]) {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) {
    return [0, 0, l]
  }
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h
  if (max === r) {
    h = (g - b) / d + (g < b ? 6 : 0)
  } else if (max === g) {
    h = (b - r) / d + 2
  } else {
    h = (r - g) / d + 4
  }
  return [h / 6, s, l]
}

function hslToRgb([h, s, l]) {
  if (s === 0) {
    return [l, l, l]
  }
  const hue = (p, q, t) => {
    if (t < 0) t += 1
    if (t > 1) t -= 1
    if (t < 1 / 6) return p + (q - p) * 6 * t
    if (t < 1 / 2) return q
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
    return p
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  return [hue(p, q, h + 1 / 3), hue(p, q, h), hue(p, q, h - 1 / 3)]
}

/**
 * Raise a colour's HSL lightness just enough to reach `minContrast` against
 * `background`, keeping hue and saturation so the brand stays recognisable.
 * Colours that already pass, or are not hex, are returned unchanged.
 */
export function ensureContrast(
  color,
  background = darkThemeConfig['--panel-background-color'],
  minContrast = DARK_BRAND_MIN_CONTRAST
) {
  const hex = parseHex(color)
  if (!hex || !parseHex(background) || contrastRatio(hex, background) >= minContrast) {
    return color
  }

  const [h, s, l] = rgbToHsl(hexToRgb(hex))
  let low = l
  let high = 1
  let best = '#ffffff'
  for (let i = 0; i < 20; i++) {
    const mid = (low + high) / 2
    const candidate = rgbToHex(hslToRgb([h, s, mid]))
    if (contrastRatio(candidate, background) >= minContrast) {
      best = candidate
      high = mid
    } else {
      low = mid
    }
  }
  return best
}

/**
 * Combine the deployment theme (`INTERFACE.theme_info.colors`) with the mode
 * palette.
 *
 * Light mode keeps the historical behaviour: every token from the deployment
 * theme wins. Dark mode only keeps brand accents and the banner hue, because
 * surfaces, menu backgrounds and text colours from a light theme are not
 * readable on a dark canvas.
 *
 * Brand accents are tuned for white surfaces, and several built-in themes
 * (deep_black, tech_blue, noble_purple) use dark accents that disappear on a
 * dark panel. Dark mode therefore lightens every brand accent until it reads
 * as text on the panel background.
 */
export function resolveThemeColors(themeColors = {}, mode = 'light') {
  const palette = mode === 'dark' ? darkThemeConfig : defaultThemeConfig
  const resolved = mode === 'dark' ? { ...palette } : { ...palette, ...themeColors }

  if (mode !== 'dark') {
    if (!resolved['--menu-text-active']) {
      resolved['--menu-text-active'] = resolved['--color-primary']
    }
    return resolved
  }

  // Dark mode owns surfaces and menu states. Only the brand hue survives,
  // lifted to a readable lightness on the dark panel.
  const background = darkThemeConfig['--panel-background-color']
  for (const key of brandKeys) {
    if (themeColors[key]) {
      resolved[key] = ensureContrast(themeColors[key], background)
    }
  }
  resolved['--menu-text-active'] = themeColors['--color-primary']
    ? resolved['--color-primary']
    : darkThemeConfig['--menu-text-active']

  if (themeColors['--banner-bg']) {
    resolved['--banner-bg'] = darken(themeColors['--banner-bg'], 55)
  }

  return resolved
}
