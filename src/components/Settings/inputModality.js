import { reactive } from 'vue'
import './inputModality.scss'

const state = reactive({ pointerInteraction: false })
// Arrow keys can move within a pointer-opened menu before Escape closes it.
let pointerStarted = false
let restoringFromEscape = false
let closingMenuTrigger

// Hover menus can move focus to their trigger before any pointerdown.
export function markPointerInteraction() {
  pointerStarted = true
  state.pointerInteraction = true
}

function clearShortcutFocus({ target }) {
  target.removeAttribute('data-shortcut-focus')
}

export function markShortcutFocus(target) {
  if (target.hasAttribute('data-shortcut-focus')) return
  target.dataset.shortcutFocus = ''
  target.addEventListener('blur', clearShortcutFocus, { once: true })
}

// Keep focus on the new control, and restore its regular Tab styling after blur.
export function focusFromShortcut(target) {
  if (!target) return
  target.focus({ preventScroll: true })
  if (target.matches(':focus')) markShortcutFocus(target)
}

function markRestoredFocus(target) {
  if (
    !target?.matches(':focus') ||
    target.isContentEditable ||
    target.matches(
      'body, textarea, [role="textbox"], input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="reset"])'
    )
  ) {
    return
  }
  markShortcutFocus(target)
}

// Portalled menus, dialogs and drawers can restore focus after their leave transition.
function handleFocusIn({ target }) {
  const triggerId = closingMenuTrigger
  closingMenuTrigger = null
  if (restoringFromEscape || (triggerId && target.id === triggerId)) markRestoredFocus(target)
}

function trackInputMethod(event) {
  closingMenuTrigger = null
  restoringFromEscape = false
  if (event.type === 'pointerdown') {
    markPointerInteraction()
    return
  }
  if (event.key === 'Escape' && !event.isComposing) {
    // A click may leave focus on the same element, with no new focusin event.
    restoringFromEscape = pointerStarted
    if (restoringFromEscape) markRestoredFocus(document.activeElement)
    closingMenuTrigger = event.target
      ?.closest?.('.el-dropdown-menu')
      ?.getAttribute('aria-labelledby')
    return
  }
  if (event.key === 'Tab') pointerStarted = false
  if (event.altKey || event.ctrlKey || event.metaKey) return
  // Arrow keys scroll the page while a disclosure button keeps its existing focus.
  if (event.key.startsWith('Arrow') && event.target?.closest?.('.settings-section-toggle')) return
  const editingText = event.target?.closest?.(
    'input, textarea, [role="textbox"], [contenteditable="true"], [contenteditable=""]'
  )
  // Typing in a pointer-opened dialog does not turn its restored trigger focus
  // into keyboard navigation. Tab still enables visible focus from any control.
  if (
    event.key === 'Tab' ||
    (!editingText &&
      ['Enter', ' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(
        event.key
      ))
  ) {
    state.pointerInteraction = false
    if (event.target?.hasAttribute?.('data-shortcut-focus')) clearShortcutFocus(event)
  }
}

// Register once for the whole application, including overlays mounted outside #app.
export function installInputModality(app) {
  document.addEventListener('pointerdown', trackInputMethod, true)
  document.addEventListener('keydown', trackInputMethod, true)
  document.addEventListener('focusin', handleFocusIn, true)
  app.onUnmount(() => {
    document.removeEventListener('pointerdown', trackInputMethod, true)
    document.removeEventListener('keydown', trackInputMethod, true)
    document.removeEventListener('focusin', handleFocusIn, true)
    closingMenuTrigger = null
    pointerStarted = false
    restoringFromEscape = false
    state.pointerInteraction = false
  })
}

export default {
  computed: {
    pointerInteraction() {
      return state.pointerInteraction
    }
  }
}
