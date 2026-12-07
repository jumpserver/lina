export const THEME_MODE_KEY = 'theme'
export const THEME_MODES = ['light', 'dark', 'auto']

const DARK_QUERY = '(prefers-color-scheme: dark)'

export function normalizeThemeMode(mode) {
  return THEME_MODES.includes(mode) ? mode : null
}

/**
 * Existing deployments keep the light interface after upgrading; a brand-new
 * browser has no Lina storage yet and follows the system preference.
 * The inline script in index.html applies the same rule before first paint.
 */
export function getStoredThemeMode() {
  if (typeof localStorage === 'undefined') {
    return 'auto'
  }

  const stored = normalizeThemeMode(localStorage.getItem(THEME_MODE_KEY))
  if (stored) {
    return stored
  }

  const mode = localStorage.length > 0 ? 'light' : 'auto'
  try {
    localStorage.setItem(THEME_MODE_KEY, mode)
  } catch (e) {
    // Storage can be blocked; the current session still follows the mode.
  }
  return mode
}

export function setStoredThemeMode(mode) {
  const normalized = normalizeThemeMode(mode)
  if (!normalized || typeof localStorage === 'undefined') {
    return
  }
  try {
    localStorage.setItem(THEME_MODE_KEY, normalized)
  } catch (e) {
    // Ignore blocked storage and keep the in-memory preference.
  }
}

export function getSystemPrefersDark() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia(DARK_QUERY).matches
}

export function resolveThemeMode(mode) {
  const normalized = normalizeThemeMode(mode) || 'auto'
  if (normalized === 'auto') {
    return getSystemPrefersDark() ? 'dark' : 'light'
  }
  return normalized
}

/**
 * Apply the mode to the document and return the resolved light/dark value.
 */
export function applyThemeMode(mode) {
  const normalized = normalizeThemeMode(mode) || 'auto'
  const resolved = resolveThemeMode(normalized)

  if (typeof document !== 'undefined') {
    const root = document.documentElement
    root.classList.toggle('dark', resolved === 'dark')
    root.dataset.theme = resolved
    root.style.colorScheme = resolved

    const meta = document.querySelector('meta[name="color-scheme"]')
    if (meta) {
      meta.setAttribute('content', normalized === 'auto' ? 'light dark' : normalized)
    }
  }

  return resolved
}

export function watchSystemTheme(handler) {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {}
  }

  const media = window.matchMedia(DARK_QUERY)
  const listener = (event) => handler(event.matches)
  media.addEventListener('change', listener)
  return () => media.removeEventListener('change', listener)
}

export function watchStoredThemeMode(handler) {
  if (typeof window === 'undefined') {
    return () => {}
  }

  const listener = (event) => {
    if (event.key !== THEME_MODE_KEY) {
      return
    }
    handler(normalizeThemeMode(event.newValue))
  }
  window.addEventListener('storage', listener)
  return () => window.removeEventListener('storage', listener)
}
