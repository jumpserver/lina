<template>
  <div>
    <Echart ref="echarts" :options="options" :autoresize="true" />
  </div>
</template>

<script>
// eslint-disable-next-line no-unused-vars
import * as echarts from 'echarts'
import { mix } from '@/utils/theme/color'
import { resolveThemeColors } from '@/utils/theme/palette'
import Echart from '@/components/Dashboard/Echart.vue'
import { mapGetters } from 'vuex'

export default {
  components: { Echart },
  props: {
    datesMetrics: {
      type: Array,
      default: () => []
    },
    primaryName: {
      type: String,
      default: ''
    },
    primaryData: {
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
      // 直接解析 store 里的主题色，随模式与部署主题一起更新，不依赖 DOM 现值。
      return resolveThemeColors(this.$store.state.settings.themeColors || {}, this.resolvedTheme)
    },
    mixColors() {
      const primary = this.chartColors['--color-primary']
      const colorValue = primary.replace(/#/g, '')
      // 深色卡片下必须向黑色混色，否则柱条底部会泛白。
      const mixBase = this.resolvedTheme === 'dark' ? '000000' : 'ffffff'
      const TwoLevelColor = mix(colorValue, mixBase, 48)
      const ThreeLevelColor = mix(colorValue, mixBase, 6)
      return {
        primary,
        TwoLevelColor,
        ThreeLevelColor
      }
    },
    options() {
      const { primary, TwoLevelColor, ThreeLevelColor } = this.mixColors
      const textSecondary = this.chartColors['--color-text-secondary']
      const border = this.chartColors['--color-border']
      return {
        grid: {
          left: '2%',
          top: '3%',
          right: '2%',
          bottom: '1%',
          containLabel: true
        },
        tooltip: {
          show: true
        },
        xAxis: [
          {
            type: 'category',
            name: '',
            nameLocation: 'center',
            nameGap: 35,
            nameTextStyle: {
              color: textSecondary,
              fontSize: '16'
            },
            axisLabel: {
              color: textSecondary,
              fontSize: '14'
            },
            data: this.datesMetrics,
            axisLine: {
              lineStyle: {
                width: 2,
                color: border
              }
            },
            axisTick: {
              show: false
            }
          }
        ],
        yAxis: [
          {
            type: 'value',
            // Counts are whole numbers; avoid 0.2 / 0.4 ticks on small or empty data.
            minInterval: 1,
            name: '',
            nameLocation: 'middle',
            nameGap: 45,
            nameTextStyle: {
              color: textSecondary,
              fontSize: '16'
            },
            axisLabel: {
              color: textSecondary,
              fontSize: '14'
            },
            axisTick: {
              show: false
            },
            axisLine: {
              show: false
            },
            splitLine: {
              lineStyle: {
                color: border
              }
            }
          }
        ],
        series: [
          {
            type: 'bar',
            name: this.primaryName,
            stack: 1,
            barWidth: '20%',
            borderWidth: 0,
            itemStyle: {
              color: new echarts.graphic.LinearGradient(
                0,
                0,
                0,
                1,
                [
                  {
                    offset: 0,
                    color: TwoLevelColor
                  },
                  {
                    offset: 1,
                    color: ThreeLevelColor
                  }
                ],
                false
              )
            },
            label: {
              show: false
            },
            data: this.primaryData
          },
          {
            type: 'pictorialBar',
            name: this.primaryName,
            symbol: 'rect',
            symbolSize: ['25%', 6],
            symbolOffset: [0, -6],
            z: 12,
            itemStyle: {
              color: primary
            },
            label: {
              show: false,
              position: 'top',
              fontSize: 16
            },
            symbolPosition: 'end',
            data: this.primaryData
          }
        ]
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.echarts {
  width: 100%;
  height: 272px;
}
</style>
