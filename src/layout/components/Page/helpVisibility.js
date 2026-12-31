import { reactive } from 'vue'
import { getScopedStorageKey, preferenceStorage } from '@/utils/storage'

// Share each preference across cached pages, even when storage is unavailable.
const visibility = reactive(new Map())

export function isHelpVisible(scope) {
  const key = getScopedStorageKey(scope)
  if (!visibility.has(key)) visibility.set(key, preferenceStorage.getItem(key) !== '0')
  return visibility.get(key)
}

export function saveHelpVisibility(scope, visible) {
  const key = getScopedStorageKey(scope)
  visibility.set(key, visible)
  preferenceStorage.setItem(key, visible ? '1' : '0')
}

// Re-read the latest value if another window changes or clears a preference.
function invalidate({ key }) {
  if (key === null) visibility.clear()
  else visibility.delete(key)
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', invalidate)
  if (import.meta.hot) {
    import.meta.hot.dispose(() => window.removeEventListener('storage', invalidate))
  }
}
