import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { register } from 'node:module'
import path from 'node:path'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import Decimal from 'decimal.js'
import {
  BarChart,
  GaugeChart,
  LineChart,
  MapChart,
  PieChart,
  PictorialBarChart,
  RadarChart,
  ScatterChart
} from 'echarts/charts'
import {
  DatasetComponent,
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  TitleComponent,
  ToolboxComponent,
  TooltipComponent,
  VisualMapComponent
} from 'echarts/components'
import { init as echartsInit, use as echartsUse } from 'echarts/core'
import { LegacyGridContainLabel } from 'echarts/features'
import { SVGRenderer } from 'echarts/renderers'

register('./theme-alias-hook.mjs', import.meta.url)

const { colorRgbToHex, colorToRgba, mix } = await import('../src/utils/theme/color.js')
const { resolveThemeColors } = await import('../src/utils/theme/palette.js')
const { ECHARTS_DARK_THEME, ECHARTS_LIGHT_THEME } = await import('../src/utils/theme/echarts.js')

const srcDir = new URL('../src/', import.meta.url)

// Register the exact same chart/component/feature set as src/libs/charts/index.js
// plus SVGRenderer so we can execute real ECharts SSR rendering in Node.
echartsUse([
  SVGRenderer,
  LegacyGridContainLabel,
  BarChart,
  LineChart,
  PieChart,
  PictorialBarChart,
  ScatterChart,
  MapChart,
  RadarChart,
  GaugeChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  TitleComponent,
  DatasetComponent,
  ToolboxComponent,
  DataZoomComponent,
  VisualMapComponent
])

async function loadSfc(relPath, dependencies = {}) {
  const source = await readFile(new URL(relPath, srcDir), 'utf8')
  const { descriptor, errors } = parse(source)
  assert.deepEqual(errors, [], `${relPath} must parse without errors`)
  const script = descriptor.script.content
    .replace(/^import[\s\S]*?from\s+['"][^'"]+['"]\s*$/gm, '')
    .replace(/^import\s+['"][^'"]+['"]\s*$/gm, '')
    .replace('export default', 'return')
  const options = new Function(...Object.keys(dependencies), script)(...Object.values(dependencies))
  return { source, descriptor, options }
}

function renderWithOnDemandECharts(option, theme = ECHARTS_LIGHT_THEME) {
  const warnings = []
  const origWarn = console.warn
  const origError = console.error
  console.warn = (...args) => warnings.push(args.join(' '))
  console.error = (...args) => warnings.push(args.join(' '))
  const chart = echartsInit(null, theme, { renderer: 'svg', ssr: true, width: 480, height: 300 })
  try {
    chart.setOption(option)
    const svg = chart.renderToSVGString()
    assert.ok(svg.startsWith('<svg'), 'expected valid SVG output from echarts/core')
    const unexpectedWarnings = warnings.filter((msg) => !msg.includes('[ECharts] DEPRECATED:'))
    assert.deepEqual(
      unexpectedWarnings,
      [],
      `unexpected ECharts warnings: ${unexpectedWarnings.join('; ')}`
    )
    return svg
  } finally {
    chart.dispose()
    console.warn = origWarn
    console.error = origError
  }
}

function makeReportThemeHelpers(mode = 'light') {
  const colors = resolveThemeColors({}, mode)
  const primary = colors['--color-primary']
  const warning = colors['--color-warning']
  const colorValue = primary.replace(/#/g, '')
  const mixBase = mode === 'dark' ? '000000' : 'ffffff'

  return {
    mixColors: () => ({
      primary,
      TwoLevelColor: mix(colorValue, mixBase, 38),
      ThreeLevelColor: mix(colorValue, mixBase, 20),
      shadowColor: mix(colorValue, mixBase, 1)
    }),
    getReportChartTheme: () => ({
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
    }),
    getDistributionOptions: (data) => ({
      series: [{ type: 'pie', data }]
    })
  }
}

async function collectFiles(dirUrl) {
  const entries = await readdir(dirUrl, { withFileTypes: true })
  const results = []
  for (const entry of entries) {
    const childUrl = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dirUrl)
    if (entry.isDirectory()) {
      results.push(...(await collectFiles(childUrl)))
    } else if (entry.name.endsWith('.js') || entry.name.endsWith('.vue')) {
      results.push(childUrl)
    }
  }
  return results
}

test('src/ contains no full echarts or legacy echarts/lib/* imports', async () => {
  const files = await collectFiles(srcDir)
  assert.ok(files.length > 0)

  const importPattern = /(?:from\s+|import\s*\(\s*|import\s+)(['"])(echarts(?:\/[^'"]*)?)\1/g
  const allowedSubpaths = new Set([
    'echarts/core',
    'echarts/charts',
    'echarts/components',
    'echarts/features',
    'echarts/renderers'
  ])

  for (const fileUrl of files) {
    const content = await readFile(fileUrl, 'utf8')
    const rel = path.relative(srcDir.pathname, fileUrl.pathname)
    for (const match of content.matchAll(importPattern)) {
      const specifier = match[2]
      assert.ok(
        allowedSubpaths.has(specifier),
        `${rel} imports disallowed ECharts entry "${specifier}"`
      )
    }
  }
})

test('src/libs/charts/index.js registers LegacyGridContainLabel alongside on-demand modules', async () => {
  const source = await readFile(new URL('libs/charts/index.js', srcDir), 'utf8')
  assert.match(source, /from 'echarts\/core'/)
  assert.match(source, /LegacyGridContainLabel/)
  assert.doesNotMatch(source, /from ['"]echarts['"]/)
  assert.doesNotMatch(source, /echarts\/lib\//)
})

test('ColumnChart builds plain linear gradient for light and dark themes and renders via echarts/core', async () => {
  const { options: comp } = await loadSfc('components/Dashboard/ColumnChart.vue', {
    mix,
    resolveThemeColors,
    Echart: {},
    mapGetters: () => ({})
  })

  for (const mode of ['light', 'dark']) {
    const vm = {
      resolvedTheme: mode,
      $store: { state: { settings: { themeColors: {} } } },
      datesMetrics: ['2026-12-20', '2026-12-21'],
      primaryName: 'Sessions',
      primaryData: [5, 12]
    }
    vm.chartColors = comp.computed.chartColors.call(vm)
    vm.mixColors = comp.computed.mixColors.call(vm)
    const chartOption = comp.computed.options.call(vm)

    const gradient = chartOption.series[0].itemStyle.color
    assert.equal(gradient.type, 'linear')
    assert.deepEqual([gradient.x, gradient.y, gradient.x2, gradient.y2], [0, 0, 0, 1])
    assert.equal(gradient.global, false)
    assert.deepEqual(gradient.colorStops, [
      { offset: 0, color: vm.mixColors.TwoLevelColor },
      { offset: 1, color: vm.mixColors.ThreeLevelColor }
    ])

    const svg = renderWithOnDemandECharts(
      chartOption,
      mode === 'dark' ? ECHARTS_DARK_THEME : ECHARTS_LIGHT_THEME
    )
    assert.match(svg, /linearGradient/)
  }
})

test('report line charts use plain linear gradients and render via on-demand echarts/core', async () => {
  const lightHelpers = makeReportThemeHelpers('light')
  const darkHelpers = makeReportThemeHelpers('dark')

  const cases = [
    {
      path: 'views/reports/assets/AssetActivity.vue',
      deps: (h) => ({
        BaseReport: {},
        SummaryCountCard: {},
        UserAssetActivity: {},
        Echart: {},
        colorToRgba,
        ...h,
        reportPageMixin: {},
        ReportToolbar: {}
      }),
      computedName: 'loginTrendOptions',
      state: {
        asset_login_log_metrics: {
          dates_metrics_date: ['2026-12-20', '2026-12-21'],
          dates_metrics_total: [3, 9]
        }
      },
      expectedGradientCount: 1
    },
    {
      path: 'views/reports/assets/AssetStatistics.vue',
      deps: (h) => ({
        BaseReport: {},
        SummaryCountCard: {},
        Echart: {},
        ...h,
        reportPageMixin: {},
        ReportToolbar: {}
      }),
      computedName: 'AddedAssetOptions',
      state: {
        added_asset_metrics: {
          dates_metrics_date: ['2026-12-20', '2026-12-21'],
          dates_metrics_total: [2, 7]
        }
      },
      expectedGradientCount: 1
    },
    {
      path: 'views/reports/users/ChangePassword.vue',
      deps: (h) => ({
        BaseReport: {},
        SummaryCountCard: {},
        Echart: {},
        ...h,
        reportPageMixin: {},
        ReportToolbar: {}
      }),
      computedName: 'UserModificationOptions',
      state: {
        primaryName: 'PasswordChange',
        config: {
          user_change_password_metrics: {
            dates_metrics_date: ['2026-12-20', '2026-12-21'],
            dates_metrics_total: [1, 4]
          }
        }
      },
      expectedGradientCount: 1
    },
    {
      path: 'views/reports/users/UserActivity.vue',
      deps: (h) => ({
        BaseReport: {},
        colorToRgba,
        ...h,
        SummaryCountCard: {},
        Echart: {},
        reportPageMixin: {},
        ReportToolbar: {}
      }),
      computedName: 'loginTrendOptions',
      state: {
        config: {
          user_login_log_metrics: {
            dates_metrics_date: ['2026-12-20', '2026-12-21'],
            dates_metrics_success_total: [8, 12],
            dates_metrics_failure_total: [1, 2]
          }
        }
      },
      expectedGradientCount: 2
    },
    {
      path: 'views/reports/accounts/AccountStatistics.vue',
      deps: (h) => ({
        BaseReport: {},
        SummaryCountCard: {},
        Echart: {},
        ...h,
        RankTable: {},
        reportPageMixin: {},
        ReportToolbar: {}
      }),
      computedName: 'ChangeSecretOptions',
      state: {
        change_secret_account_metrics: {
          dates_metrics_date: ['2026-12-20', '2026-12-21'],
          dates_metrics_total: [4, 6]
        }
      },
      expectedGradientCount: 1
    }
  ]

  for (const [mode, helpers] of [
    ['light', lightHelpers],
    ['dark', darkHelpers]
  ]) {
    for (const item of cases) {
      const { options: comp } = await loadSfc(item.path, item.deps(helpers))
      const vm = {
        $t: (key) => key,
        ...item.state
      }
      const option = comp.computed[item.computedName].call(vm)
      assert.equal(option.series.length, item.expectedGradientCount)
      for (const series of option.series) {
        const gradient = series.areaStyle.normal.color
        assert.equal(gradient.type, 'linear')
        assert.deepEqual([gradient.x, gradient.y, gradient.x2, gradient.y2], [0, 0, 0, 1])
        assert.equal(gradient.global, false)
        assert.equal(gradient.colorStops.length, 3)
      }
      const svg = renderWithOnDemandECharts(
        option,
        mode === 'dark' ? ECHARTS_DARK_THEME : ECHARTS_LIGHT_THEME
      )
      assert.match(svg, /linearGradient/)
    }
  }
})

test('AccountAutomation builds plain linear gradient series in getData() and renders via echarts/core', async () => {
  const helpers = makeReportThemeHelpers('light')
  const { options: comp } = await loadSfc('views/reports/accounts/AccountAutomation.vue', {
    BaseReport: {},
    SummaryCountCard: {},
    Echart: {},
    AccountSummary: {},
    RiskSummary: {},
    reportPageMixin: {},
    ReportToolbar: {},
    getReportChartTheme: helpers.getReportChartTheme
  })

  const vm = {
    $t: (key) => key,
    $axios: { get: async () => ({}) },
    fetchReportData: async () => ({
      automation_stats: { push: 1, check: 2, backup: 3, collect: 4, change_secret: 5 },
      execution_metrics: {
        dates_metrics_date: ['2026-12-20', '2026-12-21'],
        data: {
          Push: [2, 5],
          Backup: [1, 3]
        }
      },
      account_result_metrics: {
        dates_metrics_date: ['2026-12-20', '2026-12-21'],
        dates_metrics_total_count_success: [3, 6],
        dates_metrics_total_count_failed: [0, 1]
      }
    }),
    loadTableData: async () => {},
    automation_stats: {},
    execution_metrics: {
      dates_metrics_date: [],
      legend: [],
      dates_metrics_total: {},
      series: []
    },
    account_result_metrics: {},
    riskCounter: []
  }

  await comp.methods.getData.call(vm)
  assert.equal(vm.execution_metrics.series.length, 2)
  for (const series of vm.execution_metrics.series) {
    assert.deepEqual(series.areaStyle.color, {
      type: 'linear',
      x: 0,
      y: 0,
      x2: 0,
      y2: 1,
      colorStops: [
        { offset: 0, color: 'rgba(0, 136, 212, 0.4)' },
        { offset: 1, color: 'rgba(0, 136, 212, 0.05)' }
      ],
      global: false
    })
  }

  const option = comp.computed.ExecutionMetricsOptions.call(vm)
  const svg = renderWithOnDemandECharts(option)
  assert.match(svg, /linearGradient/)
})

test('RiskSummary initializes via echarts/core + initECharts, handles theme switch, click navigation, and empty state', async () => {
  const initCalls = []
  const initEChartsCalls = []
  const instances = []

  const createMockChart = () => {
    const listeners = new Map()
    const instance = {
      optionsSet: [],
      disposed: false,
      resized: 0,
      setOption(opt) {
        this.optionsSet.push(opt)
      },
      on(event, handler) {
        listeners.set(event, handler)
      },
      trigger(event, payload) {
        listeners.get(event)?.(payload)
      },
      hasListener(event) {
        return listeners.has(event)
      },
      dispose() {
        this.disposed = true
      },
      resize() {
        this.resized += 1
      }
    }
    instances.push(instance)
    return instance
  }

  const helpers = makeReportThemeHelpers('light')
  const { options: comp } = await loadSfc('views/reports/pam/Dashboard/RiskSummary.vue', {
    init: (el, theme) => {
      initCalls.push({ el, theme, registeredFirst: initEChartsCalls.length > 0 })
      return createMockChart()
    },
    mapGetters: () => ({}),
    Title: {},
    initECharts: () => {
      initEChartsCalls.push(true)
    },
    colorRgbToHex,
    getCssVar: () => '#1ab394',
    mix,
    getReportChartTheme: helpers.getReportChartTheme,
    ECHARTS_DARK_THEME,
    ECHARTS_LIGHT_THEME
  })

  const pushedRoutes = []
  let hasPerm = true
  const chartEl = { id: 'risk-chart' }
  const vm = {
    $t: (key) => key,
    $hasPerm: (perm) => perm === 'accounts.view_accountrisk' && hasPerm,
    $router: { push: (route) => pushedRoutes.push(route) },
    $refs: { chartRef: chartEl },
    resolvedTheme: 'light',
    ...comp.data.call({ $t: (key) => key })
  }
  for (const [name, fn] of Object.entries(comp.methods)) {
    vm[name] = fn.bind(vm)
  }
  Object.defineProperty(vm, 'noRisk', {
    get: () => comp.computed.noRisk.call(vm)
  })
  Object.defineProperty(vm, 'chartOption', {
    get: () => comp.computed.chartOption.call(vm)
  })

  // Initial loading counters ('.') are not treated as empty state.
  assert.equal(vm.noRisk, false)

  // All-zero numeric counters trigger empty state.
  for (const key of Object.keys(vm.counter)) {
    vm.counter[key] = 0
  }
  assert.equal(vm.noRisk, true)

  // Any positive risk disables empty state.
  vm.counter.total_weak_password_accounts = 3
  assert.equal(vm.noRisk, false)

  // Real echarts/core renders the generated option cleanly.
  renderWithOnDemandECharts(vm.chartOption, ECHARTS_LIGHT_THEME)

  // initChart calls initECharts before init(el, theme).
  vm.initChart()
  assert.equal(initCalls.length, 1)
  assert.deepEqual(initCalls[0], {
    el: chartEl,
    theme: ECHARTS_LIGHT_THEME,
    registeredFirst: true
  })
  assert.equal(instances[0].optionsSet.length, 1)
  assert.equal(instances[0].hasListener('click'), true)

  // Clicking a series item navigates to AccountCheckList; non-series clicks are ignored.
  instances[0].trigger('click', {
    componentType: 'title',
    data: { description: 'weak_password' }
  })
  assert.equal(pushedRoutes.length, 0)
  instances[0].trigger('click', {
    componentType: 'series',
    data: { description: 'weak_password' }
  })
  assert.deepEqual(pushedRoutes, [
    { name: 'AccountCheckList', query: { payload: 'weak_password' } }
  ])

  // Theme switch disposes old chart and re-initializes with dark theme.
  vm.resolvedTheme = 'dark'
  comp.watch.resolvedTheme.call(vm)
  assert.equal(instances[0].disposed, true)
  assert.equal(initCalls.length, 2)
  assert.equal(initCalls[1].theme, ECHARTS_DARK_THEME)
  assert.equal(instances[1].hasListener('click'), true)

  // Without view_accountrisk permission, click handler is not attached.
  hasPerm = false
  comp.watch.resolvedTheme.call(vm)
  assert.equal(instances[1].disposed, true)
  assert.equal(instances[2].hasListener('click'), false)

  // Missing chartRef does not throw or initialize a chart.
  vm.$refs.chartRef = null
  const beforeCount = initCalls.length
  vm.initChart()
  assert.equal(initCalls.length, beforeCount)
})

test('MissionSummery relies on <Echart> without legacy init logic and renders via echarts/core', async () => {
  const { source, options: comp } = await loadSfc(
    'views/reports/pam/Dashboard/MissionSummery.vue',
    {
      Title: {},
      Echart: {}
    }
  )

  assert.doesNotMatch(source, /from ['"]echarts/)
  assert.doesNotMatch(source, /echarts\/lib\//)
  assert.equal(comp.methods.initChart, undefined)
  assert.equal(comp.methods.updateChart, undefined)
  assert.equal(comp.methods.resizeChart, undefined)
  assert.equal(comp.watch, undefined)

  const vm = {
    $t: (key) => key,
    $axios: {
      get: async () => ({
        total_count_change_secret_automation: 2,
        total_count_push_account_automation: 4,
        total_count_gathered_account_automation: 1,
        total_count_backup_account_automation: 3,
        total_count_integration_application: 5
      })
    },
    ...comp.data.call({ $t: (key) => key })
  }
  vm.getResourcesCount = comp.methods.getResourcesCount.bind(vm)
  assert.equal('chart' in vm, false)

  await comp.mounted.call(vm)
  const option = comp.computed.chartOption.call(vm)
  assert.equal(option.series[0].type, 'pie')
  assert.deepEqual(
    option.series[0].data.map((item) => item.value),
    [2, 4, 1, 3, 5]
  )

  renderWithOnDemandECharts(option)
})

test('RingChart has no legacy echarts/lib/* imports and renders via echarts/core', async () => {
  const { source, options: comp } = await loadSfc('components/Dashboard/RingChart.vue', {
    Decimal,
    Echart: {},
    colorToRgba,
    resolveThemeColors,
    mapGetters: () => ({})
  })

  assert.doesNotMatch(source, /echarts\/lib\//)

  const vm = {
    $t: (key) => key,
    resolvedTheme: 'light',
    $store: { state: { settings: { themeColors: {} } } },
    config: {
      total: 10,
      active: 4,
      title: 'Assets',
      chartTitle: 'Active Assets',
      data: [
        { name: 'Active', value: 4 },
        { name: 'Zero', value: 0 },
        { name: 'Inactive', value: 6 }
      ]
    }
  }
  vm.chartColors = comp.computed.chartColors.call(vm)
  vm.chartData = comp.computed.chartData.call(vm)
  const option = comp.computed.options.call(vm)

  assert.equal(vm.chartData[1].value, '-')
  assert.equal(option.series[0].type, 'pie')
  renderWithOnDemandECharts(option)
})
