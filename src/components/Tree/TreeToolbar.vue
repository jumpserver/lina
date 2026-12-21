<template>
  <div
    ref="toolbar"
    class="tree-toolbar"
    :class="{
      'is-pointer': pointerInteraction,
      'tree-view-header': $slots.header,
      'has-header-search': $slots.search,
      'has-panel-search': showSearch && searchVisible
    }"
  >
    <slot name="header" />
    <slot name="search" />
    <div class="x-tree__header-actions">
      <slot name="prepend" />
      <el-button
        v-if="showSearch"
        ref="searchButton"
        aria-keyshortcuts="T"
        :aria-expanded="searchVisible"
        :aria-label="$t('TreeActionSearch')"
        :title="$hideButtonTooltips ? '' : $t('TreeActionSearch')"
        :class="{ 'is-search-open': searchVisible, 'is-focus-returned': searchFocusReturned }"
        class="x-tree__tool-button"
        @mousedown.prevent
        @blur="searchFocusReturned = false"
        @click="toggleSearch"
      >
        <el-icon class="x-tree__tool-icon"><Search /></el-icon>
      </el-button>
      <el-dropdown
        v-if="showMenu"
        v-bind="treeDropdownProps"
        ref="dropdown"
        :persistent="false"
        :max-height="menuMaxHeight"
        :placement="placement"
        :popper-class="['x-tree-tools-popper', menuClass].join(' ')"
        :teleported="teleported"
        @command="handleCommand"
        @visible-change="handleMenuVisibility"
      >
        <el-button
          :aria-label="$t('TreeSettings')"
          :title="$hideButtonTooltips || menuOpen ? '' : $t('TreeSettings')"
          :class="{ 'is-active': menuOpen }"
          class="x-tree__tool-button tree-settings-trigger"
          @click="handleMenuTrigger"
          @keydown.enter.space.down="handleMenuTrigger"
          @keydown.esc="handleMenuEscape"
        >
          <svg-icon class="x-tree__tool-icon" icon-class="list-settings" />
        </el-button>
        <template #dropdown>
          <el-dropdown-menu
            v-bind="treeMenuProps"
            class="x-tree-tools__menu"
            :aria-label="$t('TreeActions')"
            @focus.self="!pointerInteraction && focusCheckedOption($event)"
          >
            <slot />
            <template v-if="sidebar">
              <li class="x-tree-tools__divider" role="separator" />
              <el-dropdown-item command="collapse-sidebar" aria-keyshortcuts="C">
                <span class="x-tree-tools__icon"
                  ><svg-icon icon-class="tree-sidebar-collapse"
                /></span>
                <span>{{ $t('TreeSidebarCollapse') }}</span>
                <kbd class="x-tree-tools__shortcut" aria-hidden="true">C</kbd>
              </el-dropdown-item>
            </template>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
      <el-tooltip
        v-else-if="sidebar"
        ref="collapseTip"
        :hide-after="0"
        :enterable="false"
        :trigger-keys="[]"
        :content="$t('TreeSidebarCollapse')"
        :disabled="$hideButtonTooltips"
        :show-after="450"
        placement="bottom-end"
      >
        <span class="tree-tool-host">
          <TreeSidebarToggle
            v-if="!showSearch && !$slots.prepend"
            expanded
            class="tree-collapse-trigger"
            @click="handleCollapse"
          />
          <el-button
            v-else
            :aria-label="$t('TreeSidebarCollapse')"
            aria-expanded="true"
            aria-keyshortcuts="C"
            class="x-tree__tool-button tree-collapse-trigger"
            @click="handleCollapse"
          >
            <svg-icon class="x-tree__tool-icon" icon-class="tree-sidebar-collapse" />
          </el-button>
        </span>
      </el-tooltip>
    </div>
  </div>
  <transition
    :duration="{ enter: 110, leave: 0 }"
    name="x-tree-search"
    @enter="$emit('focus-search')"
    @before-leave="focusSearchButton"
  >
    <div v-if="showSearch && searchVisible" class="tree-search-row">
      <slot name="panel-search" />
    </div>
  </transition>
</template>

<script setup>
import { computed, inject, onBeforeUnmount, onMounted, ref, useSlots } from 'vue'
import TreeSidebarToggle from './TreeSidebarToggle.vue'
import inputModality from '@/components/Settings/inputModality'
import { canUseSearchShortcut, isVisible } from '@/components/Settings/searchShortcut'
import { treeDropdownProps, treeMenuProps } from '@/components/Tree/dropdown'

defineOptions({ mixins: [inputModality] })

const props = defineProps({
  showSearch: Boolean,
  searchVisible: Boolean,
  showMenu: Boolean,
  menuClass: { type: String, default: '' },
  placement: { type: String, default: 'bottom-end' },
  teleported: { type: Boolean, default: true }
})
const emit = defineEmits(['toggle-search', 'focus-search', 'command'])
const slots = useSlots()

const toolbar = ref(null)
const getTreeSidebarAction = inject('getTreeSidebarAction', null)
const sidebar = computed(() => getTreeSidebarAction?.(toolbar.value))
const searchButton = ref(null)
const collapseTip = ref(null)
const searchFocusReturned = ref(false)
const dropdown = ref(null)
const menuOpen = ref(false)
const menuMaxHeight = ref()
let menuOpening = false

function updateMenuHeight() {
  const anchor = toolbar.value?.getBoundingClientRect()
  if (!anchor) return
  const available = /^(left|right)/.test(props.placement)
    ? window.innerHeight
    : Math.max(anchor.top, window.innerHeight - anchor.bottom)
  // Leave room for the popper gap, border and viewport edge.
  menuMaxHeight.value = Math.max(32, Math.floor(available) - 14)
}

function handleCollapse(event) {
  // The tree is hidden with v-show, so its tooltip can outlive the trigger.
  collapseTip.value?.onClose()
  sidebar.value.toggle(event)
}

function handleMenuTrigger() {
  // Element Plus schedules the menu after the trigger event. Escape can arrive first.
  menuOpening = !menuOpen.value
}

function handleMenuVisibility(visible) {
  menuOpening = false
  menuOpen.value = visible
  if (visible) {
    updateMenuHeight()
    window.addEventListener('resize', updateMenuHeight)
  } else {
    window.removeEventListener('resize', updateMenuHeight)
  }
}

function handleMenuEscape(event) {
  if (!menuOpening && !menuOpen.value) return
  event.stopPropagation()
  menuOpening = false
  dropdown.value?.handleClose()
}

function focusSearchButton() {
  if (!searchButton.value) return
  searchFocusReturned.value = true
  searchButton.value.$el.focus({ preventScroll: true })
}

function toggleSearch() {
  emit('toggle-search')
}

function handleTreeShortcut(event) {
  const key = event.key?.toLowerCase()
  const toggle = key === 'c' && sidebar.value
  const owner = toggle ? sidebar.value.getTrigger() : toolbar.value
  const search = key === 't' && (props.showSearch || slots.search) && !menuOpen.value
  if (
    (!toggle && !search) ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.shiftKey ||
    (!menuOpen.value && event.target?.closest?.('[role="menu"], [role="listbox"]')) ||
    !isVisible(owner) ||
    !canUseSearchShortcut(event, { owner, popover: '.node-search-popper' })
  ) {
    return
  }

  const panel = event.target?.closest?.('.tree-panel')
  if (panel && !panel.contains(toolbar.value)) return

  event.preventDefault()
  if (toggle) {
    if (menuOpen.value) dropdown.value?.handleClose()
    sidebar.value.toggle(event)
    return
  }
  if (props.searchVisible || slots.search) {
    emit('focus-search')
  } else {
    toggleSearch()
  }
}

onMounted(() => document.addEventListener('keydown', handleTreeShortcut))
onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleTreeShortcut)
  window.removeEventListener('resize', updateMenuHeight)
})

function handleCommand(command, item, event) {
  if (command === 'collapse-sidebar') {
    sidebar.value?.toggle(event)
    return
  }
  emit('command', command)
}

function focusCheckedOption({ currentTarget: menu }) {
  // Element Plus skips radio groups. Keep keyboard entry on the first group
  // when the only action item follows the settings.
  if (!menu.matches(':focus-visible')) return
  requestAnimationFrame(() => {
    if (!menu.contains(document.activeElement)) return
    const first = menu.querySelector(
      '.el-dropdown-menu__item:not(.is-disabled), input[role="switch"]:enabled, input[type="radio"]:checked:enabled'
    )
    if (first?.matches('input')) {
      first.focus({ preventScroll: true })
      first.closest('.x-tree-settings__radio, .el-switch')?.scrollIntoView({
        block: 'nearest',
        inline: 'nearest'
      })
    }
  })
}

defineExpose({
  handleClose: () => dropdown.value?.handleClose()
})
</script>

<style lang="scss" scoped>
@use './XTree/toolbar' as treeToolbar;

.tree-toolbar {
  display: flex;
  align-items: center;
  flex: none;
  gap: 6px;
  box-sizing: border-box;
  min-width: 0;
  height: var(--tree-table-header-height, 42px);
  padding: 0 8px 0 6px;
  border-bottom: 1px solid var(--panel-border-color, var(--el-border-color));
  background: var(--el-bg-color);

  > :deep(.el-dropdown) {
    min-width: 0;
  }

  // Escape restores focus to the trigger even after a pointer click.
  &.is-pointer :deep(:is(.tree-view-selector, .tree-settings-trigger):focus) {
    outline: none;
  }

  &.has-panel-search {
    border-bottom: none;
    padding-bottom: 1px;
  }

  &.has-header-search {
    height: var(--x-tree-toolbar-height, 42px);
    padding: var(--x-tree-toolbar-padding-block, 6px) var(--x-tree-toolbar-padding-inline, 10px);
    border-bottom: none;
  }
}

.x-tree__header-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-left: auto;
  min-width: 0;
  flex-shrink: 0;
}

.tree-tool-host {
  display: inline-flex;
}

.tree-search-row {
  display: flex;
  flex: none;
  min-width: 0;
  padding: 0 10px 8px;
  background: var(--el-bg-color);
}

@include treeToolbar.search-transition('x-tree-search');

.x-tree__header-actions {
  :deep(.x-tree__tool-button) {
    display: inline-flex;
    justify-content: center;
    align-items: center;
    flex: none;
    margin: 0;
    width: var(--tree-tool-size);
    min-width: var(--tree-tool-size);
    height: var(--tree-tool-size);
    padding: 0;
    border: 0;
    border-radius: var(--list-corner-radius, 4px);
    box-shadow: none;
    color: var(--tree-muted-color);
    background: transparent;

    &:not(.is-disabled):is(:hover, .is-search-open) {
      color: var(--el-text-color-primary);
      background: var(--tree-hover-bg);
    }

    &:focus-visible {
      outline: 2px solid var(--el-color-primary);
      outline-offset: -2px;
    }

    &.is-focus-returned:focus {
      outline: none;
    }

    &.is-active {
      color: var(--tree-active-color);
      background: var(--tree-active-bg);
    }

    &.is-disabled {
      color: var(--el-text-color-disabled);
    }
  }

  :deep(.x-tree__tool-icon) {
    width: var(--table-tool-icon-size);
    height: var(--table-tool-icon-size);
    margin: 0;
    font-size: var(--table-tool-icon-size);
  }
}
</style>

<style lang="scss">
@use './XTree/toolbar' as treeToolbar;

kbd.x-tree-tools__shortcut {
  display: inline-grid;
  place-items: center;
  flex: none;
  width: 16px;
  height: 16px;
  box-sizing: border-box;
  border: 1px solid var(--el-border-color);
  border-radius: var(--list-corner-radius, 4px);
  background: var(--el-fill-color-light);
  color: var(--tree-muted-color);
  font: 500 10px/1 var(--tree-font-family);

  @media screen and (max-width: 767px), (hover: none) and (pointer: coarse) {
    display: none;
  }
}

@keyframes tree-ring-rotate {
  to {
    transform: rotate(360deg);
  }
}

:is(.x-tree__body, .z-tree__body).compact-loading {
  // Keep the fading mask below the toolbar even when a rerender replaces
  // the temporary positioning class added by v-loading.
  position: relative;

  > .el-loading-mask .el-loading-spinner::before {
    @include treeToolbar.loading-ring(var(--el-loading-spinner-size), 2.5px);
    color: #6b7580;

    html.dark & {
      color: var(--el-text-color-regular);
    }
  }
}

.tree-panel,
.x-tree {
  --x-tree-icon-size: 14px;
  --x-tree-toggle-icon-size: 8px;
  --x-tree-toggle-padding: 5px;
  --x-tree-icon-gap: 10px;
  --tree-row-action-gap: 25px;
  // Align the narrower right-facing tip with the edge of the down chevron.
  --tree-chevron-offset: 1.625px;
}

.tree-panel,
.x-tree,
.tree-table-content,
.x-tree-scope-tip,
.x-tree-tools-popper {
  --tree-text-color: #1f2328;
  --tree-muted-color: #59636e;
  --tree-chevron-color: #848d97;
  --tree-hover-bg: rgba(129, 139, 152, 0.1);
  --tree-font-family:
    -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif;
  --tree-tool-size: 28px;
  --tree-search-height: 26px;
  --tree-title-size: 13px;
  --tree-font-size: 12px;

  html.dark & {
    --tree-text-color: var(--el-text-color-primary);
    --tree-muted-color: var(--el-text-color-regular);
    --tree-chevron-color: var(--el-text-color-secondary);
  }
  --tree-active-color: var(--el-color-primary-dark-2);
  --tree-active-bg: var(--el-color-primary-light-9);
  @supports (color: color-mix(in srgb, black, white)) {
    --tree-active-color: color-mix(
      in srgb,
      var(--el-color-primary) 55%,
      var(--el-text-color-primary)
    );
    --tree-active-bg: color-mix(in srgb, var(--el-color-primary) 11%, var(--el-bg-color));
    html.dark & {
      --tree-active-bg: color-mix(in srgb, var(--tree-active-color) 26%, var(--el-bg-color));
    }
  }
}

.tree-toolbar ~ :is(.x-tree__body, .z-tree__body).is-scrolled,
.tree-toolbar ~ .x-tree > .x-tree__body.is-scrolled {
  --tree-scroll-divider: transparent;
  box-shadow:
    inset 0 1px 0 var(--tree-scroll-divider),
    inset 0 4px 4px -4px rgb(31 35 40 / 8%);

  .is-search-visible & {
    --tree-scroll-divider: var(--panel-border-color, var(--el-border-color));
  }
}

/* Menus live under body when Element Plus teleports them outside the panel. */
.x-tree-tools-popper:is(.el-popper, .x-tree-context-menu) {
  --tree-menu-inset: 4px;
  min-width: 148px;
  width: max-content;
  max-width: min(350px, calc(100vw - 16px));
  box-sizing: border-box;
  padding: 0;
  border: 1px solid var(--el-border-color-light);
  border-radius: var(--list-corner-radius, 4px);
  background: var(--el-bg-color-overlay);
  box-shadow: 0 2px 8px rgb(31 35 40 / 9%);
  font-family: var(--tree-font-family);

  &.el-zoom-in-top-leave-active {
    transition-duration: 0s;
  }

  // Keep padding inside the scroll area so separators can span the menu.
  &:is(ul),
  &.x-tree-context-menu,
  .el-dropdown-menu {
    padding: var(--tree-menu-inset);
  }
  .el-dropdown-menu {
    background: transparent;
  }
  .el-dropdown-menu__item,
  .x-tree-context-menu__item,
  .x-tree-settings__toggle .el-switch,
  .x-tree-settings__radio {
    display: flex;
    align-items: center;
    box-sizing: border-box;
    min-width: 0;
    width: 100%;
    height: auto;
    min-height: 28px;
    gap: 8px;
    margin: 0;
    padding: 4px 8px;
    border-radius: var(--list-corner-radius, 4px);
    color: var(--tree-text-color);
    background: transparent;
    font: 400 var(--tree-font-size)/1.5 var(--tree-font-family);
    white-space: normal;
    overflow-wrap: anywhere;
    cursor: pointer;
    outline: none;

    &:not(.is-disabled):is(
        [role='menu']:not([data-keyboard]) *:hover,
        [role='menu'][data-keyboard] *:focus-within
      ) {
      color: var(--tree-text-color);
      background: var(--tree-hover-bg);

      .tree-menu__external-icon {
        visibility: visible;
      }

      &.is-danger {
        color: var(--el-color-danger);
        background: var(--el-color-danger-light-9);

        .x-tree-tools__icon {
          color: inherit;
        }
      }
    }
    &.is-disabled[aria-busy='true'] {
      cursor: progress;
    }
    &.is-disabled:not([aria-busy='true']) {
      cursor: not-allowed;
      color: var(--el-text-color-disabled);
    }
  }

  &.tree-view-popper {
    .tree-view-menu {
      padding-block: 6px;
    }

    .el-dropdown-menu__item {
      min-height: 34px;
    }
  }

  .x-tree-tools__icon,
  .x-tree-tools__arrow,
  .x-tree-tools__check {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    color: inherit;
    font-size: 14px;
    margin-right: 0;

    > .el-icon,
    > .svg-icon {
      width: 14px;
      height: 14px;
      margin: 0;
    }
  }

  .x-tree-tools__icon {
    color: var(--tree-muted-color);
  }

  .is-disabled:not([aria-busy='true']) .x-tree-tools__icon {
    color: inherit;
  }

  .x-tree-tools__arrow,
  .x-tree-tools__shortcut,
  .x-tree-tools__check {
    margin-left: auto;
  }

  .x-tree-tools__check {
    color: var(--el-color-primary);
  }

  // Center the 16px check and keycap in the same column as the 22px switch.
  .x-tree-tools__menu:has(.x-tree-settings__toggle) {
    .x-tree-tools__shortcut,
    .x-tree-tools__check {
      margin-right: 3px;
    }
  }

  .x-tree-tools__divider {
    height: 1px;
    margin: 5px calc(-1 * var(--tree-menu-inset));
    background: var(--el-border-color-lighter);
    list-style: none;
    &:first-child {
      display: none;
    }
  }

  .x-tree-settings__title,
  .x-tree-settings__toggle .el-switch {
    padding: 4px 8px;
    color: var(--tree-muted-color);
    font-size: 11px;
    line-height: 16px;
    list-style: none;
  }

  .x-tree-settings__toggle,
  .x-tree-settings__radio-list {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .x-tree-settings__toggle .el-switch {
    --el-switch-off-color: var(--tree-chevron-color);
    justify-content: space-between;

    &:has(.x-tree-tools__icon) {
      color: var(--tree-text-color);
      font: 400 var(--tree-font-size)/1.5 var(--tree-font-family);

      .el-switch__label {
        display: flex;
        align-items: center;
        gap: 8px;
      }
    }

    // Keep the whole menu row clickable around the compact switch.
    .el-switch__core {
      min-width: 22px;
      height: 12px;
    }

    .el-switch__action {
      width: 8px;
      height: 8px;
    }

    &.is-checked .el-switch__action {
      left: calc(100% - 9px);
    }

    // The entire row already shows keyboard focus.
    &:has(:focus-visible) .el-switch__core {
      outline: none;
    }

    .el-switch__label {
      height: auto;
      margin: 0;
      color: inherit;
      font: inherit;
      white-space: normal;

      > span {
        font: inherit;
      }
    }
  }

  .x-tree-settings__radio-list {
    .el-radio-group {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      width: 100%;
    }
  }

  .x-tree-settings__radio {
    .el-radio__label {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      flex: 1;
      padding: 0;
      color: inherit;
      font: inherit;
    }

    // Keep the native input focusable and reserve the checkmark's space on every row.
    .el-radio__input {
      position: absolute;
      clip-path: inset(50%);
    }
    &:not(.is-checked) .x-tree-tools__check {
      visibility: hidden;
    }
  }
}

.x-tree-scope-tip.el-popper.is-dark {
  max-width: min(332px, calc(100vw - 24px));
  padding: 7px 10px;
  border: 0;
  border-radius: 6px;
  background: #36404d;
  color: #fff;
  box-shadow: 0 2px 8px rgb(31 35 40 / 15%);
  font: 400 var(--tree-font-size)/1.65 var(--tree-font-family);
  text-align: start;
  text-wrap: pretty;
}
</style>
