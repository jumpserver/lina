import { contrastRatio, darkThemeConfig } from './palette'

// watermark-js-plus defaults to multiplying every glyph by 0.5. Pass 1
// explicitly so the configured colour alpha is the only transparency and the
// colour maths below matches what the canvas paints.
export const WATERMARK_GLOBAL_ALPHA = 1

const LIGHT_SURFACE = '#ffffff'

// Floor for light mode: very faint configured colours are raised to this
// contrast so the watermark stays visible across monitors and colour profiles.
const LIGHT_MIN_CONTRAST = 1.5

function parseColor(input) {
  const value = String(input || '').trim()
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(value)
  if (hex) {
    let digits = hex[1]
    if (digits.length <= 4) {
      digits = digits
        .split('')
        .map((char) => char + char)
        .join('')
    }
    const channels = [0, 2, 4].map((i) => Number.parseInt(digits.slice(i, i + 2), 16))
    const alpha = digits.length === 8 ? Number.parseInt(digits.slice(6, 8), 16) / 255 : 1
    return { rgb: channels, alpha }
  }

  const fn = /^rgba?\(([^)]+)\)$/i.exec(value)
  if (fn) {
    const parts = fn[1].split(/[\s,/]+/).filter(Boolean)
    if (parts.length < 3) {
      return null
    }
    const rgb = parts.slice(0, 3).map(Number)
    let alpha = parts[3] === undefined ? 1 : Number.parseFloat(parts[3])
    if (parts[3]?.endsWith('%')) {
      alpha /= 100
    }
    if (rgb.some((c) => !Number.isFinite(c)) || !Number.isFinite(alpha)) {
      return null
    }
    return { rgb, alpha: Math.min(1, Math.max(0, alpha)) }
  }
  return null
}

function toHex(rgb) {
  return '#' + rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')
}

function composite(rgb, alpha, background) {
  const bg = [1, 3, 5].map((i) => Number.parseInt(background.slice(i, i + 2), 16))
  return toHex(rgb.map((c, i) => c * alpha + bg[i] * (1 - alpha)))
}

// Smallest painted alpha that reaches `target` contrast, or null if even a
// fully opaque glyph cannot.
function alphaForContrast(rgb, background, target) {
  if (contrastRatio(composite(rgb, 1, background), background) < target) {
    return null
  }
  let low = 0
  let high = 1
  for (let i = 0; i < 20; i++) {
    const mid = (low + high) / 2
    if (contrastRatio(composite(rgb, mid, background), background) >= target) {
      high = mid
    } else {
      low = mid
    }
  }
  return high
}

// Nearest darker version of `rgb` that reaches `target` contrast against
// `background`. Needed when even a fully opaque glyph is too close to the
// surface, e.g. white on a white page, where alpha alone can never help.
function darkenForContrast(rgb, background, target) {
  if (contrastRatio(toHex(rgb), background) >= target) {
    return rgb
  }
  let low = 0
  let high = 1
  for (let i = 0; i < 20; i++) {
    const mid = (low + high) / 2
    const candidate = rgb.map((c) => c * mid)
    if (contrastRatio(toHex(candidate), background) >= target) {
      low = mid
    } else {
      high = mid
    }
  }
  return rgb.map((c) => c * low)
}

/**
 * The watermark colour is configured once and tuned against white pages. Light
 * mode keeps the configured alpha unless it would paint below the visibility
 * floor, so faint colours still show on any display; the configured alpha is
 * the only transparency because globalAlpha is 1. Colours too close to white to
 * ever reach the floor (white or near-white) are darkened instead, otherwise
 * they would stay invisible no matter how opaque they are. On a dark canvas the
 * same light glyphs stand out roughly twice as much, so dark mode rescales the
 * alpha until the watermark has the contrast against the dark panel that the
 * floored light watermark has against white. A dark configured colour would
 * vanish on the dark panel, so it is inverted rather than lost: the watermark
 * is a security control and must stay visible.
 */
export function adaptWatermarkColor(color, mode = 'light', globalAlpha = WATERMARK_GLOBAL_ALPHA) {
  const parsed = parseColor(color)
  if (!parsed) {
    return color
  }

  const { rgb, alpha } = parsed
  const configured = alpha * globalAlpha
  const floorAlpha = alphaForContrast(rgb, LIGHT_SURFACE, LIGHT_MIN_CONTRAST)
  const visibleRgb = floorAlpha === null ? darkenForContrast(rgb, LIGHT_SURFACE, LIGHT_MIN_CONTRAST) : rgb
  const lightPainted = Math.max(
    configured,
    floorAlpha ?? alphaForContrast(visibleRgb, LIGHT_SURFACE, LIGHT_MIN_CONTRAST) ?? 1
  )
  if (mode !== 'dark') {
    if (visibleRgb === rgb && lightPainted <= configured) {
      return color
    }
    const nextAlpha = Math.min(1, lightPainted / globalAlpha)
    return `rgba(${visibleRgb.map(Math.round).join(', ')}, ${Number(nextAlpha.toFixed(3))})`
  }

  const target = contrastRatio(composite(visibleRgb, lightPainted, LIGHT_SURFACE), LIGHT_SURFACE)
  const darkSurface = darkThemeConfig['--panel-background-color']

  // Glyphs darker than the panel only read as a faint shadow, so flip them to
  // the light side before matching contrast.
  const darkerThanSurface =
    contrastRatio(toHex(visibleRgb), '#000000') <= contrastRatio(darkSurface, '#000000')
  const channels = darkerThanSurface ? visibleRgb.map((c) => 255 - c) : visibleRgb
  const painted = alphaForContrast(channels, darkSurface, target) ?? 1

  const nextAlpha = Math.min(1, painted / globalAlpha)
  return `rgba(${channels.map(Math.round).join(', ')}, ${Number(nextAlpha.toFixed(3))})`
}
