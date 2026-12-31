<template>
  <el-dropdown
    v-if="menuAnchor"
    ref="menu"
    class="resource-type-menu-controller"
    virtual-triggering
    :virtual-ref="menuAnchor"
    :trigger="[]"
    :trigger-keys="[]"
    :persistent="false"
    :hide-on-click="false"
    max-height="inherit"
    @visible-change="!$event && emit('close')"
  >
    <template #dropdown>
      <el-dropdown-menu :aria-label="$t('ResourceType')">
        <slot v-if="!items.length" name="empty" />
        <template v-for="[section, options] in sections" :key="section">
          <li class="resource-type-menu__heading" role="presentation">{{ section }}</li>
          <el-dropdown-item
            v-for="item in options"
            :key="item.id"
            class="resource-type-select__option"
            @click="emit('update:modelValue', item.id)"
          >
            <ResourceTypeLabel :item="item" />
          </el-dropdown-item>
        </template>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
  <el-select
    v-else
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
    <template #label>
      <ResourceTypeLabel v-if="current" :item="current" hide-icon />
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
        <ResourceTypeLabel :item="item" />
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
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { DCaret } from '@element-plus/icons-vue'
import ResourceTypeLabel from './ResourceTypeLabel.vue'

const props = defineProps({
  items: { type: Array, required: true },
  modelValue: [String, Number],
  menuAnchor: HTMLElement,
  disabled: Boolean
})
const emit = defineEmits(['update:modelValue', 'close'])
const menu = ref(null)
const table = props.menuAnchor?.closest('.el-table')
const initialPosition = props.menuAnchor?.getBoundingClientRect()
function dismiss() {
  // A scroll that brought the trigger into view can fire after the click.
  const { top, left } = props.menuAnchor.getBoundingClientRect()
  if (top !== initialPosition.top || left !== initialPosition.left) emit('close')
}
onMounted(() => {
  table?.addEventListener('scroll', dismiss, true)
  menu.value?.handleOpen()
})
onBeforeUnmount(() => table?.removeEventListener('scroll', dismiss, true))
// Once counts arrive, the menu may only fit above the clicked row.
watch(
  () => props.items.length,
  () => menu.value?.popperRef?.updatePopper(),
  { flush: 'post' }
)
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
  // ElSelect consumes Escape even while collapsed. Let the owner decide
  // whether the surrounding dialog can close in that case.
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    emit('close')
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

function focus() {
  select.value?.focus()
}

defineExpose({ focus })
</script>

<style lang="scss" scoped>
// The trigger is in the table and the menu is teleported. An empty
// inline wrapper below the page would create a vertical scrollbar.
.resource-type-menu-controller {
  display: none;
}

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
  &.is-open :deep(.resource-type-select__count),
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
}
</style>
<style lang="scss">
@use '@/styles/dropdown-menu' as menu;
.resource-type-menu {
  @include menu.colors;

  &.el-dropdown__popper {
    width: min(244px, 100vw - 16px);

    .el-scrollbar {
      max-height: inherit;
    }

    .el-dropdown-menu {
      padding: menu.$padding-y menu.$padding-x;
    }
  }

  .el-select-dropdown__wrap {
    min-width: min(244px, 100vw - 64px);
    max-height: min(330px, 50dvh);
  }

  .el-select-group__title,
  &__heading {
    @include menu.heading(10px);
    height: auto;
    font-weight: 400;
    color: var(--el-text-color-secondary);
  }

  .resource-type-select__option + .resource-type-menu__heading::before {
    content: '';
    display: block;
    @include menu.divider;
    margin: 0 -10px 10px;
  }

  .el-select-group__wrap:not(:last-of-type) {
    padding-bottom: 10px;
    &::after {
      inset-inline: 0;
      bottom: 5px;
      background-color: var(--el-border-color-lighter);
    }
  }

  :is(.el-select-dropdown, .el-dropdown-menu) .resource-type-select__option {
    display: flex;
    gap: 8px;
    align-items: center;
    height: menu.$row-height;
    padding: 0 10px;
    line-height: 20px;
    font-size: menu.$font-size;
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
