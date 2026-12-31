// GitHub's label palette, arranged in two rows of matching hues.
export const LABEL_COLORS = [
  '#b60205',
  '#d93f0b',
  '#fbca04',
  '#0e8a16',
  '#006b75',
  '#1d76db',
  '#0052cc',
  '#5319e7',
  '#e99695',
  '#f9d0c4',
  '#fef2c0',
  '#c2e0c6',
  '#bfdadc',
  '#c5def5',
  '#bfd4f2',
  '#d4c5f9'
]

// Two rows of eight 24px swatches, with 6px gaps and 11px per side.
export const labelPalettePopover = {
  width: 'min(256px, calc(100vw - 16px))',
  popperStyle: {
    padding: '10px',
    borderRadius: 'var(--dropdown-panel-radius)',
    transition: 'none'
  },
  hideAfter: 0
}

export function labelHex(value) {
  const hex = String(value ?? '')
    .trim()
    .replace(/^#/, '')
    .toLowerCase()
  if (/^[0-9a-f]{6}$/.test(hex)) return '#' + hex
  if (/^[0-9a-f]{3}$/.test(hex)) return '#' + hex.replace(/./g, '$&$&')
  return ''
}

export function randomLabelColor(current) {
  const color = labelHex(current)
  const choices = LABEL_COLORS.filter((item) => item !== color)
  return choices[Math.floor(Math.random() * choices.length)]
}
