import { reactive } from 'vue'
import './inputModality.scss'

const state = reactive({ pointerInteraction: false })
let consumers = 0
let closingMenuTrigger

// Hover menus can move focus to their trigger before any pointerdown.
export function markPointerInteraction() {
  state.pointerInteraction = true
}

export function markShortcutFocus(target) {
  if (target.hasAttribute('data-shortcut-focus')) return
  target.dataset.shortcutFocus = ''
  target.addEventListener('blur', () => delete target.dataset.shortcutFocus, { once: true })
}

// Keep focus on the new control, and restore its regular Tab styling after blur.
export function focusFromShortcut(target) {
  if (!target) return
  target.focus({ preventScroll: true })
  if (target.matches(':focus')) markShortcutFocus(target)
}

// Element Plus returns focus from a teleported menu to its labelled trigger on Escape.
// Keep the focus for keyboard navigation and suppress only that return's outline.
function handleFocusIn({ target }) {
  const triggerId = closingMenuTrigger
  closingMenuTrigger = null
  if (!triggerId || target.id !== triggerId) return
  markShortcutFocus(target)
}

function trackInputMethod(event) {
  closingMenuTrigger = null
  if (event.type === 'pointerdown') {
    markPointerInteraction()
    return
  }
  if (event.key === 'Escape') {
    closingMenuTrigger = event.target
      ?.closest?.('.el-dropdown-menu')
      ?.getAttribute('aria-labelledby')
    return
  }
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
  }
}

export default {
  computed: {
    pointerInteraction() {
      return state.pointerInteraction
    }
  },
  mounted() {
    if (consumers++ === 0) {
      document.addEventListener('pointerdown', trackInputMethod, true)
      document.addEventListener('keydown', trackInputMethod, true)
      document.addEventListener('focusin', handleFocusIn, true)
    }
  },
  beforeUnmount() {
    if (--consumers === 0) {
      document.removeEventListener('pointerdown', trackInputMethod, true)
      document.removeEventListener('keydown', trackInputMethod, true)
      document.removeEventListener('focusin', handleFocusIn, true)
      closingMenuTrigger = null
      state.pointerInteraction = false
    }
  }
}
