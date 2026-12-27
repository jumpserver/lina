let current

export function clearSettingHighlight() {
  current?.cancel()
  current = null
}

export function highlightSetting(element, { hold = 180, inlineOutset = 0 } = {}) {
  clearSettingHighlight()
  const fadeIn = 60
  const fadeOut = 760
  const duration = fadeIn + hold + fadeOut
  const backgroundColor = 'var(--page-heading-hover-bg)'
  const highlight = { color: 'var(--settings-navigation-accent)', backgroundColor }
  if (inlineOutset) {
    // Extend the fill without moving text or changing line breaks.
    highlight.borderRadius = 'var(--list-corner-radius, 4px)'
    highlight.boxShadow = `-${inlineOutset}px 0 ${backgroundColor}, ${inlineOutset}px 0 ${backgroundColor}`
  }
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const frames = reducedMotion
    ? [highlight, highlight]
    : [
        {},
        { ...highlight, offset: fadeIn / duration },
        { ...highlight, offset: (fadeIn + hold) / duration },
        {}
      ]
  const animation = element.animate(frames, { duration })
  current = animation
  animation.onfinish = animation.oncancel = () => {
    if (current === animation) current = null
  }
  return animation
}
