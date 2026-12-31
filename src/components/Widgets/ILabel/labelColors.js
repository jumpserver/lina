import { contrastRatio } from '@/utils/theme/palette'

const neutral = '#57606a'

function solidColor(value) {
  const color = typeof value === 'string' ? value.trim() : ''
  if (/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(color)) return color
  // The picker stores hex. Older labels can use a CSS name or rgb() instead.
  if (!color || !globalThis.CSS?.supports('color', color)) return neutral
  const context = document.createElement('canvas').getContext('2d')
  if (!context) return neutral
  context.fillStyle = neutral
  context.fillStyle = color
  return context.fillStyle.startsWith('#') ? context.fillStyle : neutral
}

export function labelColors(value) {
  const background = solidColor(value)
  // Prefer white on saturated colors. Reserve black for bright fills such
  // as yellow, lime and pastels, independent of the surrounding theme.
  const whiteContrast = contrastRatio(background, '#fff')
  const darkText = whiteContrast < 2.5
  const text = darkText ? '#000' : '#fff'
  // Keep the name quieter than the value only when both remain readable.
  const secondary = darkText ? '#30363d' : '#e4eaf1'
  return {
    '--label-color': background,
    '--label-text': text,
    '--label-shadow': !darkText && whiteContrast < 4.5 ? '0 1px 1px rgb(0 0 0 / 22%)' : 'none',
    '--label-muted': contrastRatio(background, secondary) >= 4.5 ? secondary : text
  }
}
