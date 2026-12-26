<template>
  <el-tag
    v-bind="el"
    class="tag-formatter resource-label"
    :closable="closable"
    :style="colors"
    disable-transitions
    effect="plain"
    size="small"
    @click="$emit('click', label)"
  >
    <span
      v-button-tooltip:[tooltipPlacement]="showTooltip ? labelHint($t, name, value) : null"
      class="label-content"
      role="group"
      :aria-label="title"
    >
      <span class="label-key">{{ name }}</span>
      <template v-if="hasValue">
        <svg-icon icon-class="condition-contains" class="label-colon" aria-hidden="true" />
        <span class="label-value">{{ value }}</span>
      </template>
    </span>
  </el-tag>
</template>

<script setup>
import { computed } from 'vue'
import { labelColors } from './labelColors'
import { labelHint } from './labelHint'

const props = defineProps({
  label: { type: [Object, String], required: true },
  el: { type: Object, default: () => ({}) },
  showTooltip: { type: Boolean, default: true },
  tooltipPlacement: String,
  closable: Boolean
})
defineEmits(['click'])

// Strings are still used by detail formatters. Only the first colon separates
// a key, since a value may itself be an address or a URL.
const data = computed(() => {
  const label = props.label
  if (typeof label !== 'string') return label || {}
  const at = label.indexOf(':')
  if (at < 0) return { name: label }
  return { name: label.slice(0, at), value: label.slice(at + 1) }
})
const colors = computed(() => labelColors(data.value.color))
const name = computed(() => data.value.name ?? data.value.key)
const value = computed(() => data.value.value)
const hasValue = computed(() => value.value != null && value.value !== '')
const title = computed(() => (hasValue.value ? name.value + ': ' + value.value : name.value))
</script>

<style lang="scss" scoped>
.resource-label.el-tag {
  display: inline-flex;
  align-items: center;
  box-sizing: border-box;
  width: max-content;
  min-width: 0;
  max-width: var(--label-max-width, 180px);
  height: 20px;
  padding: 0 6px;
  line-height: 1;
  font-size: 12px;
  font-weight: 600;
  color: var(--label-text);
  text-shadow: var(--label-shadow);
  background-color: var(--label-color);
  border: 1px solid color-mix(in srgb, var(--label-text) 16%, transparent);
  border-radius: 999px;
  white-space: nowrap;
  vertical-align: middle;

  :deep(.el-tag__content) {
    display: inline-flex;
    min-width: 0;
    max-width: 100%;
    align-items: center;
  }

  // The tracks split a constrained pill equally until the shorter side fits.
  .label-content {
    display: inline-grid;
    grid-template-columns: minmax(0, max-content) auto minmax(0, max-content);
    min-width: 0;
    max-width: 100%;
    align-items: center;
  }

  :deep(.el-tag__close) {
    color: inherit;

    &:hover {
      background-color: color-mix(in srgb, currentColor 14%, transparent);
    }
  }

  .label-key,
  .label-value {
    min-width: 0;
    overflow: hidden;
    line-height: 16px;
    text-overflow: ellipsis;
  }

  .label-colon {
    flex: none;
    font-size: 12px;
    color: var(--label-muted);
  }

  .label-key:has(+ .label-colon) {
    color: var(--label-muted);
  }
}
</style>
