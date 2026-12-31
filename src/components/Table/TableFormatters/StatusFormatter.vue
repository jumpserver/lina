<template>
  <div>
    <StatusIcon
      v-button-tooltip.verbatim="tipText"
      standalone
      :icon="icon"
      :class="statusKey + 'Status'"
    />
  </div>
</template>

<script>
import BaseFormatter from './base.vue'
import StatusIcon from './StatusIcon.vue'

export default {
  name: 'StatusFormatter',
  extends: BaseFormatter,
  components: { StatusIcon },
  props: {
    formatterArgsDefault: {
      type: Object,
      default() {
        return {
          faChoices: {
            true: 'fa-check text-primary',
            false: 'fa-times text-danger'
          },
          getChoicesKey(val) {
            return !!val
          },
          getTip(val, col) {},
          hasTips: false
        }
      }
    }
  },
  data() {
    return {
      formatterArgs: Object.assign(this.formatterArgsDefault, this.col.formatterArgs)
    }
  },
  computed: {
    statusKey() {
      return this.formatterArgs.getChoicesKey(this.cellValue)
    },
    icon() {
      return this.formatterArgs.faChoices[this.statusKey] || ''
    },
    tipText() {
      if (!this.formatterArgs.hasTips) return ''
      const value = this.formatterArgs.getTip(this.cellValue, this)
      const tips = Array.isArray(value) ? value : [value]
      return tips.map((tip) => this.$tooltipText(tip)).join('\n')
    }
  }
}
</script>

<style scoped></style>
