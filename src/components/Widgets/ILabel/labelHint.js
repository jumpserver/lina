export function labelHint(t, name, value) {
  const content = [{ label: t('LabelName'), prefix: ': ', value: name }]
  if (value != null && value !== '') {
    content.push({ label: t('LabelFilterValueLabel'), prefix: ': ', value })
  }
  return { content, hideOnScroll: true }
}
