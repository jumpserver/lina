import { registerTheme } from 'echarts/core'

export const ECHARTS_LIGHT_THEME = 'lina-light'
export const ECHARTS_DARK_THEME = 'lina-dark'

// ECharts leaves a pending showDelay timer running on mouseout. Let CSS delay
// the reveal instead, so hiding the tooltip immediately cancels it.
const tooltip = {
  className: 'lina-chart-tooltip',
  showDelay: 0,
  hideDelay: 0,
  displayTransition: false
}

const lightTheme = {
  backgroundColor: 'transparent',
  tooltip,
  textStyle: {
    color: '#292827'
  },
  title: {
    textStyle: {
      color: '#292827'
    },
    subtextStyle: {
      color: '#7c7c7c'
    }
  },
  legend: {
    textStyle: {
      color: '#7c7c7c'
    }
  }
}

const darkTheme = {
  darkMode: true,
  backgroundColor: 'transparent',
  tooltip,
  textStyle: {
    color: '#e5eaf3'
  },
  title: {
    textStyle: {
      color: '#e5eaf3'
    },
    subtextStyle: {
      color: '#a3a6ad'
    }
  },
  legend: {
    textStyle: {
      color: '#a3a6ad'
    }
  }
}

registerTheme(ECHARTS_LIGHT_THEME, lightTheme)
registerTheme(ECHARTS_DARK_THEME, darkTheme)
