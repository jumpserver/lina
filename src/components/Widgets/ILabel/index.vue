<template>
  <el-tag
    v-bind="el"
    class="tag-formatter resource-label"
    :class="{ 'is-name-only': !hasValue }"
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
      <template v-if="displayValue != null">
        <svg-icon icon-class="condition-contains" class="label-colon" aria-hidden="true" />
        <span class="label-value">{{ displayValue }}</span>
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
  valuePlaceholder: String,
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
const name = computed(() => data.value.name ?? data.value.key)
const value = computed(() => data.value.value)
const hasValue = computed(() => value.value != null && value.value !== '')
const colors = computed(() => (hasValue.value ? labelColors(data.value.color) : null))
const displayValue = computed(() => (hasValue.value ? value.value : props.valuePlaceholder))
const title = computed(() =>
  displayValue.value == null ? name.value : name.value + ': ' + displayValue.value
)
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

  // Name-only pills stay monochrome in both themes, including "All values".
  &.is-name-only {
    --label-color: #fff;
    --label-text: #000;
    --label-muted: #000;
    --label-shadow: none;
    border-color: #000;
  }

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
