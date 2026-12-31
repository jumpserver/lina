const EDITABLE_SELECTOR =
  'input:not([type="radio"], [role="menu"] [role="switch"]), textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="searchbox"], [role="combobox"], [role="spinbutton"]'
// Floating reference panels explicitly allow interaction with the page beneath them.
const DIALOG_SELECTOR =
  '[role="dialog"]:not([aria-modal="false"]), [role="alertdialog"], dialog[open]'

// iPadOS can request desktop sites and report itself as a touch-capable Mac.
export const isIPad =
  /iPad/i.test(navigator.userAgent) ||
  /iPad/i.test(navigator.platform) ||
  (/Mac/i.test(navigator.platform) && navigator.maxTouchPoints > 1)
export const isApplePlatform = isIPad || /Mac|iPhone/i.test(navigator.platform)
function matchesModifier(event) {
  return isApplePlatform ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey
}

export const moreSearchShortcut = {
  label: isApplePlatform ? '⌘ + /' : 'Ctrl + /',
  aria: isApplePlatform ? 'Meta+/' : 'Control+/',
  hasModifier: matchesModifier
}

export const literalSearchShortcut = {
  modifier: isApplePlatform ? '⌘' : 'Ctrl',
  aria: isApplePlatform ? 'Meta+Enter' : 'Control+Enter',
  matches(event) {
    return event.key === 'Enter' && !event.altKey && !event.shiftKey && matchesModifier(event)
  }
}

export const clearSearchShortcut = {
  label: isApplePlatform ? '⌘ + ⌫' : 'Ctrl + Backspace',
  aria: isApplePlatform ? 'Meta+Backspace' : 'Control+Backspace',
  matches(event) {
    if (event.key !== 'Backspace' || event.altKey || event.shiftKey) return false
    return matchesModifier(event)
  }
}

export function isVisible(element) {
  if (!element?.isConnected || !element.getClientRects().length) return false
  if (element.closest('[hidden], [inert], [aria-hidden="true"]')) return false
  if (element.checkVisibility) {
    return element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
  }
  const style = getComputedStyle(element)
  return style.visibility !== 'hidden' && style.visibility !== 'collapse'
}

export function canUseSearchShortcut(event, { owner, popover, allowInput } = {}) {
  if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.repeat) {
    return false
  }
  const path = event.composedPath?.() || [event.target]
  const editing = [...path, document.activeElement].some((element) => {
    if (element === allowInput) return false
    return element?.isContentEditable || element?.closest?.(EDITABLE_SELECTOR)
  })
  if (editing) return false

  // Reopened dialogs keep their DOM order. A teleported popover can sit above them.
  const layers = document.querySelectorAll(
    popover ? `${DIALOG_SELECTOR}, ${popover}` : DIALOG_SELECTOR
  )
  let topLayer = null
  let topIndex = -Infinity
  for (const layer of layers) {
    if (!isVisible(layer)) continue
    if (!owner) return false
    const overlay = layer.closest('.el-overlay, .el-popper') || layer
    const index = Number(getComputedStyle(overlay).zIndex) || 0
    if (index >= topIndex) {
      topLayer = layer
      topIndex = index
    }
  }
  return !topLayer || topLayer.contains(owner)
}
