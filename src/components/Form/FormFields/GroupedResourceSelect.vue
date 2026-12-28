<template>
  <el-select
    ref="select"
    :model-value="modelValue"
    :disabled="disabled"
    :aria-label="$t('ResourceType')"
    :suffix-icon="DCaret"
    :show-arrow="false"
    :offset="4"
    class="resource-type-select"
    :class="{ 'is-open': opened }"
    popper-class="resource-type-menu"
    placement="bottom-start"
    @visible-change="opened = $event"
    @keydown.capture="navigate"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <template #prefix>
      <svg-icon v-if="current?.icon" :icon-class="current.icon" aria-hidden="true" />
    </template>
    <template #label="{ label }">
      <span v-button-tooltip.overflow.verbatim="label" class="resource-type-select__name">{{
        label
      }}</span>
      <span v-if="current?.count != null" class="resource-type-select__count">{{
        current.count
      }}</span>
    </template>
    <el-option-group
      v-for="[section, options] in sections"
      :key="section"
      :label="section"
      role="group"
      :aria-label="section"
    >
      <el-option
        v-for="item in options"
        :key="item.id"
        :value="item.id"
        :label="item.label"
        class="resource-type-select__option"
        :class="{ 'is-failed': item.failed }"
      >
        <svg-icon v-if="item.icon" :icon-class="item.icon" aria-hidden="true" />
        <span v-button-tooltip.overflow.verbatim="item.label" class="resource-type-select__name">
          {{ item.label }}
        </span>
        <span v-if="item.count != null" class="resource-type-select__count">{{ item.count }}</span>
        <svg-icon
          v-if="item.id === modelValue"
          class="resource-type-select__check"
          icon-class="tree-check"
          aria-hidden="true"
        />
      </el-option>
    </el-option-group>
  </el-select>
</template>

<script setup>
import { computed, ref } from 'vue'
import { DCaret } from '@element-plus/icons-vue'

const props = defineProps({
  items: { type: Array, required: true },
  modelValue: { type: [String, Number], required: true },
  disabled: Boolean
})
const emit = defineEmits(['update:modelValue'])
const select = ref(null)
const opened = ref(false)
const current = computed(() => props.items.find((item) => item.id === props.modelValue))
const sections = computed(() => {
  const groups = new Map()
  for (const item of props.items) {
    if (!groups.has(item.section)) groups.set(item.section, [])
    groups.get(item.section).push(item)
  }
  return groups
})

// Closed selects cycle through types directly. With the menu open, Element
// Plus owns option focus, scrolling, Enter and Escape.
function navigate(event) {
  if (
    opened.value ||
    props.disabled ||
    event.isComposing ||
    event.altKey ||
    event.metaKey ||
    event.ctrlKey
  ) {
    return
  }
  const step = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[event.key] || 0
  if (!step && event.key !== 'Home' && event.key !== 'End') return
  const choices = [...sections.value.values()].flat()
  if (!choices.length) return
  event.preventDefault()
  event.stopPropagation()
  const index = choices.indexOf(current.value)
  let next = (index + step + choices.length) % choices.length
  if (event.key === 'Home') next = 0
  if (event.key === 'End') next = choices.length - 1
  emit('update:modelValue', choices[next].id)
}

function focus({ open = false } = {}) {
  select.value?.focus()
  if (open && !opened.value) select.value?.toggleMenu()
}

defineExpose({ focus })
</script>

<style lang="scss" scoped>
.resource-type-select {
  width: 100%;
  flex: none;

  :deep(.el-select__wrapper) {
    min-height: 30px;
    font-size: 13px;
  }

  :deep(.el-select__wrapper.is-hovering) {
    box-shadow: none;
  }

  &.is-open :deep(.el-select__prefix),
  &.is-open .resource-type-select__count,
  :deep(.el-select__caret) {
    color: var(--el-text-color-placeholder);
  }

  :deep(.el-select__caret) {
    font-size: 12px;
    transform: none;
    transition: none;
  }

  :deep(.el-select__placeholder) {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  &__name {
    display: block;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__count {
    flex: none;
    padding-inline: 6px;
    border-radius: 10px;
    line-height: 18px;
    font-size: 11px;
    font-weight: 400;
    font-variant-numeric: tabular-nums;
    background: var(--el-fill-color);
    color: var(--el-text-color-regular);
  }
}
</style>
<style lang="scss">
@use '@/styles/dropdown-menu' as menu;
.resource-type-menu {
  @include menu.colors;

  .el-select-dropdown__wrap {
    min-width: min(244px, 100vw - 64px);
    max-height: min(330px, 50dvh);
  }

  .el-select-group__title {
    @include menu.heading(10px);
    height: auto;
    font-weight: 400;
  }

  .el-select-group__wrap:not(:last-of-type) {
    padding-bottom: 10px;
    &::after {
      inset-inline: 0;
      bottom: 5px;
      background-color: var(--el-border-color-lighter);
    }
  }

  .el-select-dropdown .resource-type-select__option {
    display: flex;
    gap: 8px;
    align-items: center;
    height: menu.$row-height;
    padding: 0 10px;
    line-height: 20px;
    font-weight: 400;
    color: var(--dropdown-text-color);

    .svg-icon {
      flex: none;
      font-size: 15px;
      color: var(--dropdown-muted-color);
    }
    .resource-type-select__check {
      margin-inline-start: auto;
      color: inherit;
    }

    &.is-failed {
      color: var(--el-color-danger);
    }
  }
}
</style>
