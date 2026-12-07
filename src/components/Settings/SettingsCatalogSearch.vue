<template>
  <div
    :class="[
      collapsibleSearch ? 'settings-catalog__search-area' : 'settings-catalog__search-inline',
      { 'is-open': collapsibleSearch && searchOpen }
    ]"
  >
    <button
      v-if="collapsibleSearch"
      type="button"
      ref="trigger"
      class="settings-catalog__search-trigger"
      :class="{ 'has-query': query }"
      :aria-label="placeholder"
      :aria-expanded="searchOpen"
      :aria-keyshortcuts="searchShortcut ? '/' : undefined"
      @mousedown.prevent
      @click="openCompactSearch"
    >
      <el-icon aria-hidden="true"><Search /></el-icon>
    </button>
    <el-input
      ref="input"
      class="settings-catalog__search"
      :style="{
        '--settings-catalog-search-width': typeof width === 'number' ? width + 'px' : width
      }"
      :model-value="query"
      :placeholder="placeholder"
      :aria-label="placeholder"
      :aria-keyshortcuts="searchShortcut ? '/' : undefined"
      clearable
      @focus="onFocus"
      @blur="searchOpen = false"
      @keydown.esc="closeCompactSearch"
      @update:model-value="$emit('update:query', $event)"
    >
      <template v-if="showSearchIcon" #prefix>
        <el-icon aria-hidden="true"><Search /></el-icon>
      </template>
      <template v-if="searchShortcut && showShortcutHint && !query" #suffix>
        <kbd class="settings-catalog__shortcut" aria-hidden="true">/</kbd>
      </template>
    </el-input>
  </div>
</template>

<script>
const EDITABLE_SELECTOR =
  'input:not([type="radio"]), textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="searchbox"], [role="combobox"], [role="spinbutton"]'

function isVisible(element) {
  if (!element?.isConnected || !element.getClientRects().length) return false
  if (element.closest('[hidden], [inert], [aria-hidden="true"]')) return false
  if (element.checkVisibility) {
    return element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
  }
  const style = getComputedStyle(element)
  return style.visibility !== 'hidden' && style.visibility !== 'collapse'
}

export default {
  name: 'SettingsCatalogSearch',
  props: {
    query: { type: String, default: '' },
    placeholder: { type: String, required: true },
    width: { type: [Number, String], default: 320 },
    searchShortcut: Boolean,
    collapsibleSearch: Boolean,
    showShortcutHint: Boolean,
    showSearchIcon: Boolean
  },
  emits: ['update:query', 'focus'],
  data() {
    return { searchOpen: false }
  },
  mounted() {
    this.listen()
  },
  activated() {
    this.listen()
  },
  deactivated() {
    this.searchOpen = false
    this.stopListening()
  },
  beforeUnmount() {
    this.stopListening()
  },
  methods: {
    listen() {
      document.addEventListener('keydown', this.focusSearchByShortcut)
    },
    stopListening() {
      document.removeEventListener('keydown', this.focusSearchByShortcut)
    },
    onFocus() {
      this.searchOpen = true
      this.$emit('focus')
    },
    openCompactSearch() {
      this.searchOpen = true
      this.$nextTick(() => this.$refs.input?.focus())
    },
    async closeCompactSearch(event) {
      if (!this.collapsibleSearch || event?.isComposing) return
      this.searchOpen = false
      await this.$nextTick()
      if (isVisible(this.$refs.trigger)) this.$refs.trigger.focus()
    },
    focusSearchByShortcut(event) {
      if (
        !this.searchShortcut ||
        event.key !== '/' ||
        event.defaultPrevented ||
        event.isComposing ||
        event.keyCode === 229 ||
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      ) {
        return
      }
      const path = event.composedPath?.() || [event.target]
      const editing = [...path, document.activeElement].some(
        (element) => element?.isContentEditable || element?.closest?.(EDITABLE_SELECTOR)
      )
      if (editing) return
      const activeCatalog = event.target?.closest?.('.settings-catalog')
      const owner = this.$el.closest('.settings-catalog, .settings-form-section')
      if (activeCatalog && !owner?.contains(activeCatalog)) return
      if (
        [...document.querySelectorAll('[role="dialog"], [role="alertdialog"], dialog[open]')].some(
          isVisible
        )
      ) {
        return
      }
      if (this.collapsibleSearch && isVisible(this.$refs.trigger)) {
        event.preventDefault()
        this.openCompactSearch()
        return
      }
      const input = this.$refs.input?.input
      if (!input || input.disabled || input.readOnly || !isVisible(input)) return
      event.preventDefault()
      input.focus()
    }
  }
}
</script>

<style lang="scss" scoped>
.settings-catalog__search-inline {
  display: contents;
}

.settings-catalog__search-area {
  display: flex;
  flex: 1 1 0;
  justify-content: flex-end;
  min-width: var(--settings-catalog-control-height, 32px);
}

.settings-catalog__search-trigger {
  display: none;
  align-items: center;
  justify-content: center;
  width: var(--settings-catalog-control-height, 32px);
  height: var(--settings-catalog-control-height, 32px);
  padding: 0;
  border: 1px solid var(--el-border-color);
  border-radius: var(--list-corner-radius, 4px);
  background: var(--el-bg-color);
  color: var(--el-text-color-regular);
  cursor: pointer;

  &:hover {
    background: var(--el-fill-color-light);
  }

  &.has-query {
    color: var(--el-color-primary);
    border-color: currentColor;
  }
}

.settings-catalog__search {
  --el-input-height: var(--settings-catalog-control-height, 32px);
  flex: 0 1 var(--settings-catalog-search-width);
  width: var(--settings-catalog-search-width);
  height: var(--settings-catalog-control-height, 32px);
  min-width: 0;
  max-width: 100%;

  :deep(.el-input__wrapper) {
    border-radius: var(--list-corner-radius, 4px);
  }
}

.settings-catalog__shortcut {
  padding: 0 5px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 5px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-secondary);
  font-family: inherit;
  font-size: 12px;
  line-height: 16px;
}

.settings-catalog__search:focus-within .settings-catalog__shortcut {
  display: none;
}
</style>
