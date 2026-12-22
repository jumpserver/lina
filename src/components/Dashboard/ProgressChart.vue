<template>
  <div>
    <Echart ref="echarts" :options="options" :autoresize="true" class="disabled-when-print" />
  </div>
</template>

<script>
import { mix } from '@/utils/theme/color'
import { resolveThemeColors } from '@/utils/theme/palette'
import Echart from '@/components/Dashboard/Echart.vue'
import { mapGetters } from 'vuex'
import * as _ from 'lodash-es'

export default {
  components: { Echart },
  props: {
    colors: {
      type: Array,
      default: () => {
        const documentStyle = document.documentElement.style
        const themeColor = documentStyle.getPropertyValue('--color-primary')
        const colorValue = themeColor.replace(/#/g, '')
        const subCOlor = mix(colorValue, 'ffffff', 40)
        // Opaque tints keep the light-mode look of a 50% overlay on white, but
        // stay visible on dark cards where a translucent color sinks into them.
        return [
          themeColor,
          subCOlor,
          '#F3B44B',
          '#F9DAA5',
          '#535C65',
          '#A9ADB2',
          '#29448A',
          '#94A2C5'
        ]
      }
    },
    data: {
      type: Array,
      default: () => []
    }
  },
  data() {
    return {}
  },
  computed: {
    ...mapGetters(['resolvedTheme']),
    chartColors() {
      // 图例文字颜色跟随模式与部署主题，切换后 options 需要重新计算。
      return resolveThemeColors(this.$store.state.settings.themeColors || {}, this.resolvedTheme)
    },
    options() {
      const seriesList = []
      const fallbackColors = ['#64748b', '#a37757', '#7a77ac', '#5c9271']
      const labels = this.data.map((item) => item.label)
      const total = _.sumBy(this.data, function (i) {
        return i.total
      })
      for (let i = 0, len = this.data.length; i < len; i++) {
        const current = this.data[i]
        let num = (current.total / total) * 100
        num = _.floor(num, 2)
        // 颜色必须是静态值：ECharts 图例(legend)无法对函数回调求值，
        // 用回调会导致图例前的颜色小方块渲染不出来。
        const itemColor = this.colors[i] || fallbackColors[i % fallbackColors.length]
        seriesList.push({
          type: 'bar',
          stack: 'total',
          barWidth: 32,
          name: current.label,
          itemStyle: {
            borderRadius: 0,
            color: itemColor
          },
          data: [num],
          color: itemColor
        })
      }
      return {
        legend: {
          type: 'scroll',
          left: 0,
          right: 0,
          icon: 'rect',
          itemWidth: 10,
          itemHeight: 10,
          textStyle: {
            color: this.chartColors['--color-text-primary'],
            lineHeight: 10
          },
          bottom: 30,
          data: labels
        },
        color: [
          {
            colorStops: [
              {
                offset: 0,
                color: '#0176ff'
              },
              {
                offset: 1,
                color: '#0093ff'
              }
            ],
            x: 0,
            y: 0,
            x2: 1,
            y2: 0,
            type: 'linear',
            global: false
          },
          {
            colorStops: [
              {
                offset: 0,
                color: '#9700ff'
              },
              {
                offset: 1,
                color: '#9700ff'
              }
            ],
            x: 0,
            y: 0,
            x2: 1,
            y2: 0,
            type: 'linear',
            global: false
          }
        ],
        tooltip: {
          trigger: 'axis',
          axisPointer: {
            type: 'none'
          },
          formatter: () => {
            let tip = ''
            for (let i = 0; i < this.data.length; i++) {
              const current = this.data[i]
              tip += current.label + '：' + current.total + '<br/>'
            }
            return tip
          },
          appendToBody: true
        },
        grid: {
          top: '60%',
          containLabel: true,
          bottom: '-10',
          left: '0%',
          right: 1
        },
        series: seriesList,
        xAxis: {
          type: 'value',
          axisLabel: {
            show: false
          },
          axisLine: {
            show: false
          },
          axisTick: {
            show: false
          },
          splitLine: {
            show: false
          }
        },
        yAxis: {
          type: 'category',
          axisTick: {
            show: false
          },
          data: [''],
          axisLabel: {
            show: false
          },
          axisLine: {
            show: false
          },
          splitLine: {
            show: false
          }
        }
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.echarts {
  width: 100%;
  height: 72px;
}
</style>
