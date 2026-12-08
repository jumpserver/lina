import * as echarts from 'echarts'

export const ECHARTS_LIGHT_THEME = 'lina-light'
export const ECHARTS_DARK_THEME = 'lina-dark'

const lightTheme = {
  backgroundColor: 'transparent',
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

echarts.registerTheme(ECHARTS_LIGHT_THEME, lightTheme)
echarts.registerTheme(ECHARTS_DARK_THEME, darkTheme)
