<template>
  <div ref="wrap" :class="rootClass" :style="rootStyle">
    <echarts
      v-if="ready"
      ref="chart"
      v-bind="chartAttrs"
      :theme="chartTheme"
      :option="iOptions"
      autoresize
      @finished="onFinished"
    />
  </div>
</template>

<script>
import { mapGetters } from 'vuex'
import { VueECharts, initECharts } from '@/libs/charts'
import { ECHARTS_DARK_THEME, ECHARTS_LIGHT_THEME } from '@/utils/theme/echarts'

initECharts()

export default {
  components: { echarts: VueECharts },
  inheritAttrs: false,
  props: {
    options: {
      type: Object,
      required: true
    }
  },
  data() {
    const urlParams = new URLSearchParams(window.location.search)
    const isExport = urlParams.get('export') === 'true'
    return {
      isExport: isExport,
      ready: false
    }
  },
  computed: {
    ...mapGetters(['resolvedTheme']),
    chartTheme() {
      return this.resolvedTheme === 'dark' ? ECHARTS_DARK_THEME : ECHARTS_LIGHT_THEME
    },
    chartAttrs() {
      const attrs = { ...this.$attrs }
      delete attrs.class
      delete attrs.style
      delete attrs.theme
      return attrs
    },
    rootClass() {
      return ['echarts', 'echart-wrap', this.$attrs.class]
    },
    rootStyle() {
      return this.$attrs.style
    },
    iOptions() {
      return {
        ...this.options,
        animation: !this.isExport
      }
    }
  },
  created() {
    if (!window._echarts) {
      window._echarts = {
        total: new Set(),
        finished: new Set()
      }
    }
    // 唯一 id，避免重复计数
    this._chartId = `chart_${Date.now()}_${Math.random().toString(36).slice(2)}`
    window._echarts.total.add(this._chartId)
  },
  mounted() {
    if (this.tryReady()) {
      return
    }
    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(() => {
        this.tryReady()
      })
      this._ro.observe(this.$refs.wrap)
    } else {
      this._rafId = window.requestAnimationFrame(() => {
        this.ready = true
      })
    }
  },
  deactivated() {
    // A tooltip appended to the body can outlive a cached dashboard.
    this.$refs.chart?.dispatchAction({ type: 'hideTip' })
  },
  beforeUnmount() {
    if (this._ro) {
      this._ro.disconnect()
      this._ro = null
    }
    if (this._rafId) {
      window.cancelAnimationFrame(this._rafId)
    }
    if (window._echarts) {
      window._echarts.total.delete(this._chartId)
      window._echarts.finished.delete(this._chartId)
      // 可选：当没有图表时清理全局对象
      if (window._echarts.total.size === 0) {
        delete window._echarts
        delete window.echartsFinished
      }
    }
  },
  methods: {
    tryReady() {
      if (this.ready) {
        return true
      }
      const el = this.$refs.wrap
      if (el && el.clientWidth > 0 && el.clientHeight > 0) {
        this.ready = true
        if (this._ro) {
          this._ro.disconnect()
          this._ro = null
        }
        return true
      }
      return false
    },
    onFinished() {
      if (!window._echarts) return
      window._echarts.finished.add(this._chartId)
      if (window._echarts.finished.size === window._echarts.total.size) {
        window.echartsFinished = true
      }
    }
  }
}
</script>

<style>
x-vue-echarts {
  display: block;
  width: 100%;
  height: 100%;
  min-width: 0;
}
</style>

<style scoped lang="scss">
.echart-wrap {
  width: 100%;
  height: 100%;
  min-width: 0;
}
</style>
