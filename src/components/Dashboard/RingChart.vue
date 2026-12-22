<template>
  <div>
    <Echart ref="echarts" :autoresize="true" :options="options" />
  </div>
</template>

<script>
import 'echarts/lib/chart/line'
import 'echarts/lib/component/legend'

import Decimal from 'decimal.js'
import Echart from '@/components/Dashboard/Echart.vue'
import { colorToRgba } from '@/utils/theme/color'
import { resolveThemeColors } from '@/utils/theme/palette'
import { mapGetters } from 'vuex'

export default {
  components: { Echart },
  props: {
    config: {
      type: Object,
      default: () => {}
    }
  },
  computed: {
    ...mapGetters(['resolvedTheme']),
    chartColors() {
      // 颜色跟随模式与部署主题，切换后 options 需要重新计算。
      return resolveThemeColors(this.$store.state.settings.themeColors || {}, this.resolvedTheme)
    },
    chartData() {
      const data = this.config.data || []
      // minAngle keeps tiny shares visible, but a zero share must not draw a sliver.
      if (!data.some((item) => Number(item?.value ?? item) > 0)) return data
      return data.map((item) => {
        if (Number(item?.value ?? item) !== 0) return item
        return item && typeof item === 'object' ? { ...item, value: '-' } : '-'
      })
    },
    options() {
      const themeColors = this.chartColors
      const primary = themeColors['--color-primary']
      const textPrimary = themeColors['--color-text-primary']
      const textSecondary = themeColors['--color-text-secondary']
      const { total = 0, active = 0, title, color, colors } = this.config
      const activeDecimal = new Decimal(active)
      const totalDecimal = new Decimal(total)

      let percentage = activeDecimal.dividedBy(totalDecimal).times(100)
      percentage = isNaN(percentage) ? 0 : percentage
      percentage = percentage.toFixed(2)

      const formatTitle = (text) => {
        if (!text) return ''
        const maxLength = 25
        const lines = []
        for (let i = 0; i < text.length; i += maxLength) {
          lines.push(text.slice(i, i + maxLength))
        }
        return lines.join('\n')
      }

      return {
        title: [
          {
            text: formatTitle(this.config.chartTitle),
            textStyle: {
              color: textSecondary,
              fontSize: 12,
              lineHeight: 16,
              rich: {
                width: 100,
                overflow: 'break'
              }
            },
            textAlign: 'center',
            left: '48%',
            top: '32%',
            width: 100,
            overflow: 'break'
          },
          {
            left: '48%',
            top: '42%',
            textAlign: 'center',
            text: active,
            textStyle: {
              fontSize: 24,
              color: textPrimary
            },
            subtext: this.$t('Proportion') + ' ' + percentage + '%',
            subtextStyle: {
              fontSize: 12,
              color: textSecondary
            }
          }
        ],
        legend: {
          show: false
        },
        color: colors || [color || primary, colorToRgba(primary, 0.12)],
        tooltip: {
          trigger: 'item',
          formatter: '{a} <br/>{b}: {d}%'
        },
        series: [
          {
            name: title,
            type: 'pie',
            minAngle: 5,
            radius: ['72%', '90%'],
            avoidLabelOverlap: false,
            label: {
              show: false
            },
            emphasis: {
              label: {
                show: false
              }
            },
            labelLine: {
              show: false
            },
            startAngle: 180,
            data: this.chartData
          }
        ]
      }
    }
  }
}
</script>
