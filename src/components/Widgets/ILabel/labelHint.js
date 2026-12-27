function isLabelClipped(trigger) {
  // The name and value can each ellipsize even when the pill itself fits.
  const fields = trigger.querySelectorAll('.label-key, .label-value')
  if ([...fields].some((field) => field.scrollWidth > field.clientWidth)) return true

  // A table cell scrolls whole pills. Check only the text under the pointer.
  const wrapper = trigger.closest('.label-wrapper')
  if (!wrapper || wrapper.scrollWidth <= wrapper.clientWidth) return false
  const bounds = wrapper.getBoundingClientRect()
  const text = trigger.getBoundingClientRect()
  return text.left < bounds.left || text.right > bounds.right
}

export function labelHint(t, name, value) {
  return {
    hideOnScroll: true,
    content(trigger) {
      if (!isLabelClipped(trigger)) return null

      const rows = [{ label: t('LabelName'), prefix: ': ', value: name }]
      if (value != null && value !== '') {
        rows.push({ label: t('LabelFilterValueLabel'), prefix: ': ', value })
      }
      return rows
    }
  }
}
