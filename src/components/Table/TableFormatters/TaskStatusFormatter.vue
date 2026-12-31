<template>
  <StatusLabel :status="cellValue">
    {{ label }}
    <span v-if="duration" class="status-duration">{{ duration }}</span>
  </StatusLabel>
</template>

<script>
import BaseFormatter from './base.vue'
import StatusLabel from './StatusLabel.vue'
import { formatExecutionDuration } from '@/utils/common/duration'

export default {
  name: 'TaskStatusFormatter',
  extends: BaseFormatter,
  components: { StatusLabel },
  inject: {
    visibleColumnProps: { default: null }
  },
  computed: {
    label() {
      return (
        this.cellValue?.label ||
        this.row[this.col.prop + '_display'] ||
        this.col.filters?.find((item) => item.value === this.cellValue)?.text ||
        this.cellValue?.value ||
        this.cellValue
      )
    },
    duration() {
      if (this.visibleColumnProps?.has('duration') || this.visibleColumnProps?.has('time_cost')) {
        return ''
      }
      return formatExecutionDuration(this.row)
    }
  }
}
</script>

<style scoped lang="scss">
.status-duration {
  color: #737373;
  font-variant-numeric: tabular-nums;

  html.dark & {
    color: var(--el-text-color-secondary);
  }
}
</style>
