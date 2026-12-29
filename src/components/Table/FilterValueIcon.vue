<template>
  <span v-if="status || marker" class="filter-value-marker" aria-hidden="true">
    <StatusLabel v-if="status" :status="status" marker-only />
    <StatusIcon
      v-else-if="marker.icon"
      :icon="marker.icon"
      :class="marker.color"
      :standalone="!args?.showText"
    />
    <span v-else class="boolean-dash" />
  </span>
  <svg-icon v-else :icon-class="icon" aria-hidden="true" />
</template>

<script setup>
import { computed, inject } from 'vue'
import { fieldKey, positiveKey } from './TagSearch/fields'
import { booleanMarker, booleanMode } from './TableFormatters/booleanColumn'
import StatusIcon from './TableFormatters/StatusIcon.vue'
import StatusLabel from './TableFormatters/StatusLabel.vue'

const props = defineProps({
  icon: String,
  field: String,
  quick: Boolean,
  value: [String, Number, Boolean],
  column: Object
})
const getColumn = inject('getFilterColumn', () => undefined)
const key = computed(() => positiveKey(fieldKey(props.field || '')))
const column = computed(() => props.column || (key.value && getColumn(key.value)))
const args = computed(() => column.value?.formatterArgs)

const status = computed(() => {
  if (props.value == null) return
  // Other lists use "status" for a boolean or a resource-specific numeric code.
  if (args.value?.statusLabel || column.value?.formatter?.name === 'TaskStatusFormatter') {
    return args.value?.getKey?.({ cellValue: props.value }) ?? props.value
  }
})

const marker = computed(() => {
  if (!key.value || props.value == null || column.value?.remoteFilter) return
  const icons = args.value?.faChoices
  if (icons && Object.hasOwn(icons, props.value)) {
    return { icon: icons[props.value], color: args.value.classChoices?.[props.value] }
  }
  // Header choices can be True/False, search values are lowercase strings.
  const value = String(props.value).toLowerCase()
  if (value !== 'true' && value !== 'false') return
  const mode = args.value?.booleanMode ?? booleanMode(key.value)
  // Custom conditions such as "Never logged in" have no corresponding table cell.
  if (props.quick && !column.value && mode === 'attribute') return
  return booleanMarker(value, mode, {})
})
</script>

<style scoped>
.filter-value-marker {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 14px;
  height: 14px;
}

.boolean-dash::before {
  content: '-';
  color: var(--el-text-color-secondary);
}
</style>
