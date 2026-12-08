import { reactive } from 'vue'
import './inputModality.scss'

const state = reactive({ pointerInteraction: false })
let consumers = 0

// Hover menus can move focus to their trigger before any pointerdown.
export function markPointerInteraction() {
  state.pointerInteraction = true
}

function trackInputMethod(event) {
  if (event.type === 'pointerdown') {
    markPointerInteraction()
    return
  }
  if (event.key === 'Escape' || event.altKey || event.ctrlKey || event.metaKey) return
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
    }
  },
  beforeUnmount() {
    if (--consumers === 0) {
      document.removeEventListener('pointerdown', trackInputMethod, true)
      document.removeEventListener('keydown', trackInputMethod, true)
      state.pointerInteraction = false
    }
  }
}
