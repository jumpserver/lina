const EDITABLE_SELECTOR =
  'input:not([type="radio"]), textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="searchbox"], [role="combobox"], [role="spinbutton"]'

export function isVisible(element) {
  if (!element?.isConnected || !element.getClientRects().length) return false
  if (element.closest('[hidden], [inert], [aria-hidden="true"]')) return false
  if (element.checkVisibility) {
    return element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
  }
  const style = getComputedStyle(element)
  return style.visibility !== 'hidden' && style.visibility !== 'collapse'
}

// Allow search shortcuts only when typing and dialog shortcuts won't be interrupted.
export function canUseSearchShortcut(event) {
  if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.repeat) {
    return false
  }
  const path = event.composedPath?.() || [event.target]
  const editing = [...path, document.activeElement].some(
    (element) => element?.isContentEditable || element?.closest?.(EDITABLE_SELECTOR)
  )
  if (editing) return false
  const dialogs = document.querySelectorAll('[role="dialog"], [role="alertdialog"], dialog[open]')
  return ![...dialogs].some(isVisible)
}
