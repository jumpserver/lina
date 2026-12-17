import defaultThemeConfig from '@/styles/default-theme'
import { mix } from './mix'

/**
 * Dark equivalents of the semantic tokens in `styles/default-theme.js`.
 * Values follow Element Plus dark surfaces so cards, poppers and native
 * controls share the same contrast expectations.
 */
export const darkThemeConfig = {
  '--color-primary': '#1ab394',
  '--color-success': '#2793d7',
  '--color-info': '#1c84c6',
  '--color-warning': '#f8ac59',
  '--color-danger': '#ed5565',
  '--color-link': '#4fd1b1',
  '--color-text-primary': '#e5eaf3',
  '--color-text-secondary': '#a3a6ad',
  '--color-icon-primary': '#a3a6ad',
  '--color-border': '#414243',
  '--color-input-border': '#58585b',
  '--color-disabled-background': '#262727',
  '--color-disabled': '#6c6e72',
  '--color-help-text': '#8d9095',
  '--page-background-color': '#141414',
  '--page-content-background-color': '#0f0f10',
  '--panel-background-color': '#1d1e1f',
  '--panel-border-color': '#363637',
  '--banner-bg': '#103b31',
  '--submenu-bg': '#1d1e1f',
  '--menu-bg': '#1d1e1f',
  '--menu-text': '#cfd3dc',
  '--menu-text-active': '#4fd1b1',
  '--menu-hover': '#262727'
}

const brandKeys = [
  '--color-primary',
  '--color-success',
  '--color-info',
  '--color-warning',
  '--color-danger',
  '--color-link'
]

function darken(hexColor, weight) {
  const value = String(hexColor || '').replace('#', '')
  if (!/^[0-9a-f]{6}$/i.test(value)) {
    return hexColor
  }
  return mix('000000', value, weight)
}

/**
 * Combine the deployment theme (`INTERFACE.theme_info.colors`) with the mode
 * palette.
 *
 * Light mode keeps the historical behaviour: every token from the deployment
 * theme wins. Dark mode only keeps brand accents and the banner hue, because
 * surfaces, menu backgrounds and text colours from a light theme are not
 * readable on a dark canvas.
 */
export function resolveThemeColors(themeColors = {}, mode = 'light') {
  const palette = mode === 'dark' ? darkThemeConfig : defaultThemeConfig
  const resolved = mode === 'dark' ? { ...palette } : { ...palette, ...themeColors }

  if (mode !== 'dark') {
    if (!resolved['--menu-text-active']) {
      resolved['--menu-text-active'] = resolved['--color-primary']
    }
    return resolved
  }

  // Dark mode owns surfaces and menu states. Only the brand hue survives.
  for (const key of brandKeys) {
    if (themeColors[key]) {
      resolved[key] = themeColors[key]
    }
  }
  resolved['--menu-text-active'] =
    themeColors['--color-primary'] || darkThemeConfig['--menu-text-active']

  if (themeColors['--banner-bg']) {
    resolved['--banner-bg'] = darken(themeColors['--banner-bg'], 55)
  }

  return resolved
}
