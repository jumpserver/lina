import { ObjectLocalStorage } from '@/utils/common/objectLocalStorage'

export const RECENT_SEARCH_LIMIT = 20

function storageKey(userId) {
  return `settingsSearchHistory:${userId}`
}

// Only keep the user's query. Results must always come from the current index.
export function getHistory(userId) {
  if (!userId) return []
  const storage = new ObjectLocalStorage(storageKey(userId))
  const values = storage.get('list', [])
  if (!Array.isArray(values)) return []
  return values
    .filter((value) => typeof value === 'string' && value.trim())
    .slice(0, RECENT_SEARCH_LIMIT)
}

export function rememberQuery(userId, query) {
  const text = query.trim().replace(/\s+/g, ' ')
  if (!userId || !text) return
  const key = text.toLowerCase()
  const previous = getHistory(userId).filter((value) => value.toLowerCase() !== key)
  const storage = new ObjectLocalStorage(storageKey(userId))
  storage.set('list', [text, ...previous].slice(0, RECENT_SEARCH_LIMIT))
}

export function clearHistory(userId) {
  if (!userId) return
  try {
    // Removal still works when the browser's storage quota is exhausted.
    window.localStorage.removeItem(storageKey(userId))
  } catch {
    // Storage can be disabled. The dialog also clears its in-memory list.
  }
}
