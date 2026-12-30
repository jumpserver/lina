import './highlight.scss'

const SWEEP_PIXELS_PER_SECOND = 140
let current

// Limit the effect to the title's own glyph, never a badge, help button or logo.
function leadingIcon(label) {
  const targets = [
    ['.page-title-wrap', '.page-heading-left', '.page-title-icon'],
    ['.tab-page-label', '.tab-page-submenu-item-wrapper', '.pre-icon'],
    ['.detail-heading__title', '.detail-heading', '.detail-heading__icon'],
    [
      '.settings-catalog-card__title',
      '.settings-catalog-card__content',
      '.settings-catalog-card__icon'
    ]
  ]
  for (const [title, container, selector] of targets) {
    if (!label.matches(title)) continue
    const icon = label.closest(container)?.querySelector(`:scope > ${selector}`)
    if (icon?.querySelector('svg, i, .svg-external-icon') && !icon.querySelector('img')) return icon
  }
}

function prepareSweep(parts) {
  // Labels can fill a whole card or include a help icon. Trace only the visible text.
  const label = parts.at(-1)
  const text = [...label.childNodes].find(
    (node) => node.nodeType === Node.TEXT_NODE && node.data.trim()
  )
  const range = document.createRange()
  if (text) {
    range.setStart(text, text.data.length - text.data.trimStart().length)
    range.setEnd(text, text.data.trimEnd().length)
  } else {
    range.selectNodeContents(label)
  }
  // WebKit cannot clip a common heading background to text inside a button.
  // Paint the same band on each piece, measured from the start of the path.
  const boxes = parts.map((part) => part.getBoundingClientRect())
  const bounds = boxes.at(-1)
  const content = range.getBoundingClientRect()
  const start = parts.length > 1 ? boxes[0].left : Math.max(bounds.left, content.left)
  const end = Math.min(bounds.right, content.right)
  const duration = `${Math.max(0, end - start) / SWEEP_PIXELS_PER_SECOND}s`
  parts.forEach((part, index) => {
    part.style.setProperty('--settings-sweep-start', `${start - boxes[index].left}px`)
    part.style.setProperty('--settings-sweep-end', `${end - boxes[index].left}px`)
    part.style.setProperty('--settings-sweep-duration', duration)
  })
  return duration
}

export function clearSettingHighlight() {
  current?.cancel()
}

export function replaySettingHighlight(element) {
  if (!current || current.element !== element) return false
  for (const sweep of current.animations) {
    // Only the initial jump needs time for the page to settle.
    sweep.currentTime = sweep.effect.getTiming().delay
    sweep.play()
  }
  return true
}

// The form outline and search share one destination, independent of keyboard focus.
export function highlightSetting(element, router) {
  clearSettingHighlight()
  // Element Plus rewrites a tab's class list when it receives focus.
  const label = element.querySelector('.tab-page-label, .page-title-wrap') || element
  const icon = leadingIcon(label)
  const path = label.closest('.page-title-path')
  const prefix =
    path?.querySelectorAll(':scope > :is(.page-title-parent, .page-title-separator)') || []
  const parts = [...prefix, label]
  const duration = prepareSweep(parts)
  label.setAttribute('data-settings-highlight', '')
  for (const part of prefix) part.setAttribute('data-settings-highlight-prefix', '')
  if (icon) {
    icon.style.setProperty('--settings-sweep-duration', duration)
    icon.setAttribute('data-settings-highlight-icon', '')
  }
  const animations = [
    ...parts.map((part) =>
      part.getAnimations().find((a) => a.animationName === 'settings-label-sweep')
    ),
    icon?.firstElementChild.getAnimations().find((a) => a.animationName === 'settings-icon-flash')
  ].filter(Boolean)
  const controller = new AbortController()
  const options = { capture: true, signal: controller.signal }
  const unwatch = router?.afterEach((_to, _from, failure) => {
    if (!failure) cancel()
  })

  function cancel() {
    if (current?.cancel !== cancel) return
    current = null
    controller.abort()
    unwatch?.()
    for (const animation of animations) animation.cancel()
    icon?.removeAttribute('data-settings-highlight-icon')
    icon?.style.removeProperty('--settings-sweep-duration')
    label.removeAttribute('data-settings-highlight')
    for (const part of prefix) part.removeAttribute('data-settings-highlight-prefix')
    for (const part of parts) {
      part.style.removeProperty('--settings-sweep-start')
      part.style.removeProperty('--settings-sweep-end')
      part.style.removeProperty('--settings-sweep-duration')
    }
  }

  function dismissOutside(event) {
    if ((path || element).contains(event.target) || icon?.contains(event.target)) return
    // Keep the marker through pointerdown so the matching outline click can replay it.
    const button = event.target.closest('.settings-form-outline button')
    const headingId = button?.getAttribute('aria-controls')
    if (headingId && document.getElementById(headingId)?.contains(element)) return
    cancel()
  }

  document.addEventListener('pointerdown', dismissOutside, options)
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape' || event.isComposing) return
      cancel()
    },
    options
  )
  current = { element, animations, cancel }
  return current
}
