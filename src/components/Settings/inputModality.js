import { reactive } from 'vue'
import './inputModality.scss'

const state = reactive({ pointerInteraction: false })
let consumers = 0

function trackInputMethod(event) {
  if (event.type === 'pointerdown') {
    state.pointerInteraction = true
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
