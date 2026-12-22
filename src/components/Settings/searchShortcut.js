const EDITABLE_SELECTOR =
  'input:not([type="radio"], [role="menu"] [role="switch"]), textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="searchbox"], [role="combobox"], [role="spinbutton"]'
const DIALOG_SELECTOR = '[role="dialog"], [role="alertdialog"], dialog[open]'

export function isVisible(element) {
  if (!element?.isConnected || !element.getClientRects().length) return false
  if (element.closest('[hidden], [inert], [aria-hidden="true"]')) return false
  if (element.checkVisibility) {
    return element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
  }
  const style = getComputedStyle(element)
  return style.visibility !== 'hidden' && style.visibility !== 'collapse'
}

export function canUseSearchShortcut(event, { owner, popover } = {}) {
  if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.repeat) {
    return false
  }
  const path = event.composedPath?.() || [event.target]
  const editing = [...path, document.activeElement].some(
    (element) => element?.isContentEditable || element?.closest?.(EDITABLE_SELECTOR)
  )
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
