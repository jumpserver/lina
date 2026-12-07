import color from 'css-color-function'
import formula from './formula.json'
import defaultThemeConfig from '@/styles/default-theme'
import { darkThemeConfig, resolveThemeColors } from './palette'
import { mix } from './mix'

export { mix }

export function generateColors(themeColors) {
  const colors = {}
  if (!themeColors || Object.keys(themeColors).length === 0) {
    themeColors = defaultThemeConfig
  }
  let primaryColor = themeColors
  const subColor = themeColors || defaultThemeConfig
  if (typeof themeColors === 'object') {
    primaryColor = themeColors['--color-primary']
  }

  for (const [key, value] of Object.entries(formula)) {
    let replaceColor
    if (value.includes('primary')) {
      replaceColor = value.replace(/primary/g, primaryColor)
    }
    if (value.includes('success')) {
      replaceColor = value.replace(/success/g, subColor['--color-success'])
    }
    if (value.includes('info')) {
      replaceColor = value.replace(/info/g, subColor['--color-info'])
    }
    if (value.includes('warning')) {
      replaceColor = value.replace(/warning/g, subColor['--color-warning'])
    }
    if (value.includes('danger')) {
      replaceColor = value.replace(/danger/g, subColor['--color-danger'])
    }
    if (replaceColor && !replaceColor.includes('undefined')) {
      const convertColor = color.convert(replaceColor)
      colors[key] = convertColor.indexOf('rgba') > -1 ? convertColor : colorRgbToHex(convertColor)
    }
  }

  return colors
}

/* 将rgb颜色转成hex */
export function colorRgbToHex(rgb) {
  const [r, g, b] = rgb.replace(/(?:\(|\)|rgb|RGB)*/g, '').split(',')
  return '#' + ((1 << 24) + (Number(r) << 16) + (Number(g) << 8) + Number(b)).toString(16).slice(1)
}

export function getCssVar(name, fallback = '') {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return fallback
  }

  const root = document.documentElement
  const inlineValue = root.style.getPropertyValue(name)
  const computedValue = window.getComputedStyle(root).getPropertyValue(name)
  const defaultValue = fallback || defaultThemeConfig[name] || ''
  return (inlineValue || computedValue || defaultValue).trim()
}

export function colorToRgba(inputColor, alpha) {
  const fallback = alpha === 0 ? 'transparent' : inputColor
  if (!inputColor) {
    return fallback
  }

  const normalizedColor = inputColor.trim()
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(normalizedColor)) {
    const hex = normalizedColor.slice(1)
    const fullHex =
      hex.length === 3
        ? hex
            .split('')
            .map((char) => char + char)
            .join('')
        : hex
    const r = Number.parseInt(fullHex.slice(0, 2), 16)
    const g = Number.parseInt(fullHex.slice(2, 4), 16)
    const b = Number.parseInt(fullHex.slice(4, 6), 16)
    return `rgba(${r}, ${g}, ${b}, ${alpha})`
  }

  const rgbValues = normalizedColor.match(/\d+/g)
  if (normalizedColor.startsWith('rgb') && rgbValues && rgbValues.length >= 3) {
    return `rgba(${rgbValues[0]}, ${rgbValues[1]}, ${rgbValues[2]}, ${alpha})`
  }

  return fallback
}

export function setRootColors(mode = 'light') {
  // Initialize Element Plus shades too, including button keyboard-focus outlines.
  changeMenuColor(mode === 'dark' ? darkThemeConfig : defaultThemeConfig, mode)
}

function syncElementPlusColorVars(elementStyle, colorName, currentColor, isDark = false) {
  const white = 'ffffff'
  const black = '000000'
  // Element Plus dark theme mixes light-* towards black and dark-* towards white.
  const lightBase = isDark ? black : white
  const darkBase = isDark ? white : black
  const elColorKey = `--el-color-${colorName}`

  elementStyle.setProperty(elColorKey, currentColor)
  elementStyle.setProperty(
    `${elColorKey}-light-3`,
    mix(lightBase, currentColor.replace(/#/g, ''), 30)
  )
  elementStyle.setProperty(
    `${elColorKey}-light-5`,
    mix(lightBase, currentColor.replace(/#/g, ''), 50)
  )
  elementStyle.setProperty(
    `${elColorKey}-light-7`,
    mix(lightBase, currentColor.replace(/#/g, ''), 70)
  )
  elementStyle.setProperty(
    `${elColorKey}-light-8`,
    mix(lightBase, currentColor.replace(/#/g, ''), 80)
  )
  elementStyle.setProperty(
    `${elColorKey}-light-9`,
    mix(lightBase, currentColor.replace(/#/g, ''), 90)
  )
  elementStyle.setProperty(
    `${elColorKey}-dark-2`,
    mix(darkBase, currentColor.replace(/#/g, ''), 20)
  )
}

export function changeMenuColor(themeColors, mode = 'light') {
  const elementStyle = document.documentElement.style
  const isDark = mode === 'dark'
  const colors = {
    ...resolveThemeColors(themeColors, mode)
  }

  const white = 'ffffff'
  const black = '000000'

  // 旧主题的 --menu-hover 是占位值，需要根据强调色生成浅色 hover 背景。
  // 返回了完整菜单状态的新主题（如 deep_black）则直接使用 theme_info。
  const menuActiveTextColor = colors['--menu-text-active']
  const hasCompleteMenuState = colors['--menu-hover-bg'] || colors['--menu-active-bg']
  if (!hasCompleteMenuState && menuActiveTextColor) {
    colors['--menu-hover'] = mix(
      isDark ? black : white,
      menuActiveTextColor.replace(/#/g, ''),
      isDark ? 85 : 90
    )
  }

  const lights = [15, 40, 60, 90]
  const darken = [15, 30, 40, 80]

  const colorsGenMore = ['--color-primary']
  for (const key in colors) {
    const currentColor = colors[key]
    elementStyle.setProperty(key, currentColor)

    if (/^--color-(primary|success|info|warning|danger)$/.test(key)) {
      const colorName = key.replace('--color-', '')
      syncElementPlusColorVars(elementStyle, colorName, currentColor, isDark)
    }

    if (colorsGenMore.includes(key)) {
      for (const [i, light] of lights.entries()) {
        const color = mix(isDark ? black : white, currentColor.replace(/#/g, ''), light)
        elementStyle.setProperty(key + '-light' + '-' + i, color)
      }
      for (const [i, dark] of darken.entries()) {
        const color = mix(isDark ? white : black, currentColor.replace(/#/g, ''), dark)
        elementStyle.setProperty(key + '-dark' + '-' + i, color)
      }
    }

    if (key.includes('--color')) {
      const lightColor = mix(isDark ? black : white, currentColor.replace(/#/g, ''), 70)
      const darkColor = mix(isDark ? white : black, currentColor.replace(/#/g, ''), 70)
      elementStyle.setProperty(key + '-light', lightColor)
      elementStyle.setProperty(key + '-dark', darkColor)
    }
  }
}
