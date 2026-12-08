import store from '@/store'
import { mix } from '@/utils/theme/color'
import { resolveThemeColors } from '@/utils/theme/palette'

const getThemeConfig = () => {
  const mode = store.state.settings.resolvedTheme
  return {
    mode,
    colors: resolveThemeColors(store.state.settings.themeColors || {}, mode)
  }
}

export const mixColors = () => {
  const { mode, colors } = getThemeConfig()
  const primary = colors['--color-primary']
  const colorValue = primary.replace(/#/g, '')
  const mixBase = mode === 'dark' ? '000000' : 'ffffff'
  const TwoLevelColor = mix(colorValue, mixBase, 38)
  const ThreeLevelColor = mix(colorValue, mixBase, 20)
  const shadowColor = mix(colorValue, mixBase, 1)
  return {
    primary,
    TwoLevelColor,
    ThreeLevelColor,
    shadowColor
  }
}

export const getReportChartTheme = () => {
  const { colors } = getThemeConfig()
  const primary = colors['--color-primary']
  const warning = colors['--color-warning']
  return {
    primary,
    warning,
    textPrimary: colors['--color-text-primary'],
    textSecondary: colors['--color-text-secondary'],
    border: colors['--color-border'],
    panel: colors['--panel-background-color'],
    palette: [
      primary,
      colors['--color-success'],
      warning,
      colors['--color-icon-primary'],
      colors['--color-info'],
      colors['--color-danger']
    ]
  }
}

export const getDistributionOptions = (data, totalLabel) => {
  const { palette, panel, textPrimary, textSecondary } = getReportChartTheme()
  const total = data.reduce((sum, item) => sum + Number(item.value || 0), 0)
  return {
    color: palette,
    title: {
      text: total,
      subtext: totalLabel,
      left: '34%',
      top: '38%',
      textAlign: 'center',
      textStyle: {
        color: textPrimary,
        fontSize: 24,
        fontWeight: 400
      },
      subtextStyle: {
        color: textSecondary,
        fontSize: 12
      }
    },
    tooltip: {
      trigger: 'item',
      formatter: '{b}: {c} ({d}%)',
      appendToBody: true
    },
    legend: {
      orient: 'vertical',
      left: '62%',
      top: 'middle',
      icon: 'rect',
      itemWidth: 10,
      itemHeight: 10,
      itemGap: 12,
      textStyle: {
        color: textSecondary,
        fontSize: 12
      }
    },
    series: [
      {
        type: 'pie',
        minAngle: 5,
        center: ['34%', '50%'],
        radius: ['54%', '72%'],
        avoidLabelOverlap: false,
        itemStyle: {
          // 扇区分隔线跟随卡片底色，深色主题下不能再用白色。
          borderColor: panel,
          borderWidth: 2
        },
        label: {
          show: false
        },
        labelLine: {
          show: false
        },
        emphasis: {
          scaleSize: 4,
          label: {
            show: false
          }
        },
        data
      }
    ]
  }
}
