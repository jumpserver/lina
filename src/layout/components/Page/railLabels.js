// Han, kana and hangul stay upright in vertical writing, so a short title reads top to
// bottom like a column of a book. Latin or Cyrillic titles would turn on their side and
// run several times longer, so those rails show only the icon and name it on hover.
const VERTICAL_LABEL_LOCALES = new Set(['zh', 'ja', 'ko'])

export function hasVerticalRailLabels(locale) {
  const lang = String(locale || '')
    .toLowerCase()
    .split(/[-_]/)[0]
  return VERTICAL_LABEL_LOCALES.has(lang)
}
