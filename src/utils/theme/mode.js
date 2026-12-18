export const THEME_MODE_KEY = 'theme'
export const THEME_MODES = ['light', 'dark', 'auto']
export const DEFAULT_THEME_MODE = 'light'

const DARK_QUERY = '(prefers-color-scheme: dark)'
let themeFrame

export function getThemeOptions(t) {
  return [
    { value: 'light', label: t('ColorModeLight'), icon: 'nav-sun' },
    { value: 'dark', label: t('ColorModeDark'), icon: 'nav-moon' },
    { value: 'auto', label: t('FollowSystem'), icon: 'nav-color-mode' }
  ]
}

export function getCurrentThemeOption(options, mode) {
  return options.find((option) => option.value === mode) || options[0]
}

export function normalizeThemeMode(mode) {
  return THEME_MODES.includes(mode) ? mode : null
}

/**
 * Default to light unless the user has saved a valid mode. Keep the first-paint
 * script in index.html aligned so a dark system does not cause a flash.
 */
export function getStoredThemeMode() {
  // Every localStorage access can throw (blocked storage, restricted iframe),
  // so the whole read/write stays inside one guard.
  try {
    const stored = normalizeThemeMode(localStorage.getItem(THEME_MODE_KEY))
    if (stored) {
      return stored
    }

    localStorage.setItem(THEME_MODE_KEY, DEFAULT_THEME_MODE)
    return DEFAULT_THEME_MODE
  } catch (e) {
    return DEFAULT_THEME_MODE
  }
}

export function setStoredThemeMode(mode) {
  const normalized = normalizeThemeMode(mode)
  if (!normalized) {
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
  const normalized = normalizeThemeMode(mode) || DEFAULT_THEME_MODE
  if (normalized === 'auto') {
    return getSystemPrefersDark() ? 'dark' : 'light'
  }
  return normalized
}

/**
 * Apply the mode to the document and return the resolved light/dark value.
 */
export function applyThemeMode(mode) {
  const normalized = normalizeThemeMode(mode) || DEFAULT_THEME_MODE
  const resolved = resolveThemeMode(normalized)

  if (typeof document !== 'undefined') {
    const root = document.documentElement
    if (root.dataset.theme && root.dataset.theme !== resolved) {
      // Paint the new palette once before restoring component hover transitions.
      cancelAnimationFrame(themeFrame)
      root.classList.add('theme-switching')
      themeFrame = requestAnimationFrame(() => {
        themeFrame = requestAnimationFrame(() => root.classList.remove('theme-switching'))
      })
    }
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
    handler(normalizeThemeMode(event.newValue) || DEFAULT_THEME_MODE)
  }
  window.addEventListener('storage', listener)
  return () => window.removeEventListener('storage', listener)
}
