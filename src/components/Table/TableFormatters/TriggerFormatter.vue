<template>
  <span class="trigger-mode">
    <svg-icon v-if="icon" :icon-class="icon" />
    <span>{{ label }}</span>
  </span>
</template>

<script>
import BaseFormatter from './base.vue'
import { choiceIcon } from '@/components/Table/TagSearch/fieldIcon'

export default {
  name: 'TriggerFormatter',
  extends: BaseFormatter,
  computed: {
    value() {
      return this.cellValue?.value ?? this.cellValue
    },
    icon() {
      return this.value && this.value !== '-' && choiceIcon({ value: 'trigger' }, this.value)
    },
    label() {
      const getText = this.col.formatterArgs?.getText
      if (getText) return getText({ row: this.row, cellValue: this.cellValue })
      return this.cellValue?.label || this.row.trigger_display || this.value || '-'
    }
  }
}
</script>

<style scoped>
.trigger-mode {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  vertical-align: middle;
  white-space: nowrap;
}

.trigger-mode .svg-icon {
  flex: none;
  font-size: 14px;
  color: var(--el-text-color-secondary);
}
</style>
