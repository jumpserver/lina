const SWEEP_PIXELS_PER_SECOND = 140
let current

function prepareSweep(label) {
  // Labels can fill a whole card or include a help icon. Trace only the visible text.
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
  const bounds = label.getBoundingClientRect()
  const content = range.getBoundingClientRect()
  const start = Math.max(0, content.left - bounds.left)
  const end = Math.min(bounds.width, content.right - bounds.left)
  label.style.setProperty('--settings-sweep-start', `${start}px`)
  label.style.setProperty('--settings-sweep-end', `${end}px`)
  const duration = Math.max(0, end - start) / SWEEP_PIXELS_PER_SECOND
  label.style.setProperty('--settings-sweep-duration', `${duration}s`)
}

export function clearSettingHighlight() {
  current?.cancel()
}

export function replaySettingHighlight(element) {
  if (!current || current.element !== element) return false
  const { sweep } = current
  if (sweep) {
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
  prepareSweep(label)
  label.setAttribute('data-settings-highlight', '')
  const sweep = label.getAnimations().find((a) => a.animationName === 'settings-label-sweep')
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
    sweep?.cancel()
    label.removeAttribute('data-settings-highlight')
    label.style.removeProperty('--settings-sweep-start')
    label.style.removeProperty('--settings-sweep-end')
    label.style.removeProperty('--settings-sweep-duration')
  }

  function dismissOutside(event) {
    if (element.contains(event.target)) return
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
  current = { element, sweep, cancel }
  return current
}
