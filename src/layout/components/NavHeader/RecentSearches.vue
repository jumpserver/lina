<template>
  <div class="search-history">
    <div class="section-title">
      <span>{{ $t('RecentSearches') }}</span>
      <div class="history-actions">
        <button
          v-if="overflow"
          type="button"
          class="history-toggle"
          :aria-expanded="expanded"
          :aria-controls="listId"
          @click="toggle"
        >
          {{ expanded ? $t('CollapseReason') : $t('ExpandReason') }}
          <el-icon aria-hidden="true"><ArrowDown /></el-icon>
        </button>
        <button
          type="button"
          class="clear-history-btn"
          :aria-label="$t('Clear')"
          v-button-tooltip="$t('Clear')"
          @click="$emit('clear')"
        >
          <svg-icon icon-class="action-delete" aria-hidden="true" />
        </button>
      </div>
    </div>
    <div
      class="history-viewport"
      :style="{ maxHeight: collapsed ? overflow.height + 'px' : undefined }"
    >
      <div
        :id="listId"
        ref="list"
        class="history-list"
        role="listbox"
        :aria-label="$t('RecentSearches')"
        @mousemove="selected = -1"
      >
        <button
          v-for="(text, index) in items"
          :id="listId + '-' + index"
          :key="index"
          type="button"
          class="history-item"
          :class="{ 'is-hidden': collapsed && index >= overflow.firstHidden }"
          :title="text"
          role="option"
          tabindex="-1"
          :aria-selected="selected === index"
          @click="$emit('choose', text)"
        >
          <svg-icon icon-class="nav-clock" aria-hidden="true" />
          <span>{{ text }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

defineProps({
  items: { type: Array, required: true },
  listId: { type: String, required: true }
})
defineEmits(['choose', 'clear'])
const selected = defineModel('selected', { type: Number, default: -1 })
const list = ref()
const expanded = ref(false)
const overflow = ref(null)
const collapsed = computed(() => !expanded.value && !!overflow.value)

// Measure the uncut flex rows so resizing works even while the viewport is collapsed.
function measure() {
  const rows = new Set()
  const items = list.value.children
  for (const [index, item] of Array.from(items).entries()) {
    rows.add(item.offsetTop)
    if (rows.size > 2) {
      const last = items[index - 1]
      overflow.value = { firstHidden: index, height: last.offsetTop + last.offsetHeight }
      if (!expanded.value && selected.value >= index) selected.value = -1
      return
    }
  }
  overflow.value = null
  expanded.value = false
}

function toggle() {
  expanded.value = !expanded.value
  if (!expanded.value && selected.value >= overflow.value.firstHidden) selected.value = -1
}

watch(selected, (index) => {
  if (collapsed.value && index >= overflow.value.firstHidden) expanded.value = true
})

let observer
onMounted(() => {
  observer = new ResizeObserver(measure)
  observer.observe(list.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<style lang="scss" scoped>
.search-history {
  padding: 8px var(--search-inset) 18px;
  border-bottom: 1px solid var(--panel-border-color, var(--el-border-color));

  .section-title {
    padding-inline: 0;
    font-weight: 400;
  }

  button {
    border: 0;
    background: transparent;
    padding: 0;
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid var(--color-primary);
      outline-offset: -2px;
    }
  }
}

.history-actions {
  display: flex;
  align-items: center;

  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 24px;
    color: var(--el-text-color-secondary);
  }
}

.history-toggle {
  gap: 4px;
  font-size: 12px;

  &[aria-expanded='true'] .el-icon {
    transform: rotate(180deg);
  }

  &:hover {
    color: var(--el-text-color-regular);
  }

  &::after {
    content: '';
    height: 12px;
    border-inline-end: 1px solid var(--el-border-color);
    margin-inline: 6px;
  }
}

.clear-history-btn {
  width: 24px;
  font-size: 14px;

  &:hover,
  &:focus-visible {
    color: var(--el-color-danger);
  }
}

.history-viewport {
  margin-top: 6px;
  overflow: clip;
}

.history-list {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;

  // A stationary pointer should not leave a second highlight during keyboard navigation.
  &:not(:has([aria-selected='true'])) .history-item:hover,
  .history-item:is(:focus-visible, [aria-selected='true']) {
    background: var(--dropdown-hover-bg);
  }

  .history-item {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    max-width: 100%;
    box-sizing: border-box;
    padding: 4px 10px;
    border-radius: var(--list-corner-radius, 4px);
    color: var(--el-text-color-regular);
    font: inherit;
    font-size: 13px;
    line-height: 20px;

    &.is-hidden {
      visibility: hidden;
    }

    .svg-icon {
      flex: none;
      color: var(--el-text-color-secondary);
    }

    span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }
}
</style>
