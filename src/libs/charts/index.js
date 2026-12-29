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
import { use } from 'echarts/core'
import { LegacyGridContainLabel } from 'echarts/features'
import { CanvasRenderer } from 'echarts/renderers'
// vue-echarts 7+ 把根元素 x-vue-echarts{width:100%;height:100%} 的样式拆到了单独的 css,
// 必须显式导入,否则图表容器尺寸为 0,报 "[ECharts] Can't get DOM width or height"
import 'vue-echarts/style.css'

let initialized = false

/**
 * 初始化并注册 ECharts 扩展
 */
export function initECharts() {
  if (initialized) {
    return
  }
  initialized = true
  use([
    CanvasRenderer,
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
}

// 导出 VueECharts 组件，供其他地方使用
export { default as VueECharts } from 'vue-echarts'
