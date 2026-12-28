<template>
  <div
    ref="toolbar"
    class="tree-toolbar"
    :inert="locked || undefined"
    :class="{
      'is-pointer': pointerInteraction,
      'tree-view-header': $slots.header,
      'has-header-search': $slots.search,
      'has-panel-search': showSearch && searchVisible
    }"
  >
    <TreeSidebarToggle
      v-if="sidebar"
      v-button-tooltip="{ content: $t('TreeSidebarCollapse'), shortcut: 'C' }"
      expanded
      class="tree-collapse-trigger"
      @click="handleCollapse"
    />
    <slot name="header" />
    <slot name="search" />
    <div class="x-tree__header-actions">
      <slot name="prepend" />
      <TreeCountIndicator v-if="countStatus" v-bind="countStatus" />
      <el-button
        v-if="showSearch"
        v-button-tooltip="{ content: $t('TreeActionSearch'), shortcut: 'T' }"
        ref="searchButton"
        aria-keyshortcuts="T"
        :aria-expanded="searchVisible"
        :aria-label="$t('TreeActionSearch')"
        :class="{ 'is-search-open': searchVisible, 'is-focus-returned': searchFocusReturned }"
        class="x-tree__tool-button"
        @mousedown.prevent
        @blur="searchFocusReturned = false"
        @click="toggleSearch"
      >
        <el-icon class="x-tree__tool-icon"><Search /></el-icon>
      </el-button>
      <el-dropdown
        v-if="showMenu || listSearch"
        v-bind="treeDropdownProps"
        ref="dropdown"
        :persistent="false"
        :max-height="menuMaxHeight"
        :placement="placement"
        :popper-class="['x-tree-tools-popper tree-settings-popper', menuClass].join(' ')"
        :teleported="teleported"
        @command="emit('command', $event)"
        @visible-change="handleMenuVisibility"
      >
        <el-button
          v-button-tooltip="!menuOpen && $t('TreeSettings')"
          :aria-label="$t('TreeSettings')"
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
            class="x-tree-tools__menu x-tree-tools__menu--primary"
            :aria-label="$t('TreeSettings')"
            @focus.self="!pointerInteraction && focusCheckedOption($event)"
          >
            <li class="x-tree-settings__title" aria-hidden="true">{{ $t('TreeSettings') }}</li>
            <slot />
            <TreeSettingsGroup
              v-if="listSearch?.riskOnly !== undefined"
              v-model:enabled="listSearch.riskOnly"
              divided
              :title="$t('TreeRiskOnly')"
              toggle-icon="nav-shield-alert"
              :toggle-hint="$t('TreeRiskOnlyHelp')"
            />
            <template v-if="nodeActions">
              <TreeSettingsGroup
                v-if="nodeActions.showDragHandle"
                v-model:enabled="nodeActions.preferences.dragHandle"
                divided
                :title="$t('TreeNodeDragButton')"
                toggle-icon="tree-node-move"
                :toggle-hint="$t('TreeNodeDragButtonHelp')"
              />
              <TreeSettingsGroup
                v-if="nodeActions.showMenuButton"
                v-model:enabled="nodeActions.preferences.menuButton"
                :divided="!nodeActions.showDragHandle"
                :title="$t('MoreActions')"
                toggle-icon="action-more"
                :toggle-hint="$t('TreeNodeMenuButtonHelp')"
              />
              <TreeSettingsGroup
                v-if="nodeActions.showDragHandle && nodeActions.canMove"
                v-model:enabled="nodeActions.preferences.confirmMove"
                divided
                :title="$t('TreeNodeMoveConfirmation')"
                toggle-icon="tree-nodes"
                :toggle-hint="$t('TreeNodeMoveConfirmationHelp')"
              />
            </template>
            <TreeSettingsGroup
              v-if="listSearch"
              v-model:enabled="listSearch.enabled"
              divided
              :title="$t('TreeFollowListSearch')"
              toggle-icon="nav-switch"
              :toggle-hint="$t('TreeFollowListSearchHelp')"
            />
          </el-dropdown-menu>
        </template>
      </el-dropdown>
    </div>
  </div>
  <transition
    :duration="{ enter: 110, leave: 0 }"
    name="x-tree-search"
    @enter="$emit('focus-search')"
    @before-leave="focusSearchButton"
  >
    <div v-if="showSearch && searchVisible" class="tree-search-row" :inert="locked || undefined">
      <slot name="panel-search" />
    </div>
  </transition>
</template>

<script setup>
import { computed, inject, onBeforeUnmount, onMounted, ref, useSlots, watch } from 'vue'
import TreeCountIndicator from './TreeCountIndicator.vue'
import TreeSettingsGroup from './TreeSettingsGroup.vue'
import TreeSidebarToggle from './TreeSidebarToggle.vue'
import inputModality from '@/components/Settings/inputModality'
import { canUseSearchShortcut, isVisible } from '@/components/Settings/searchShortcut'
import { focusCheckedOption, treeDropdownProps, treeMenuProps } from '@/components/Tree/dropdown'

defineOptions({ mixins: [inputModality] })

const props = defineProps({
  locked: Boolean,
  nodeActions: Object,
  countStatus: Object,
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
const listSearch = inject('treeListSearch', null)
const getTreeSidebarAction = inject('getTreeSidebarAction', null)
const sidebar = computed(() => getTreeSidebarAction?.(toolbar.value))
const searchButton = ref(null)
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
  if (menuOpening || menuOpen.value) {
    menuOpening = false
    dropdown.value?.handleClose()
  }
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
  if (props.locked) return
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
    handleCollapse(event)
    return
  }
  if (props.searchVisible || slots.search) {
    emit('focus-search')
  } else {
    toggleSearch()
  }
}

watch(
  () => props.locked,
  (locked) => {
    if (locked) dropdown.value?.handleClose()
  }
)

onMounted(() => document.addEventListener('keydown', handleTreeShortcut))
onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleTreeShortcut)
  window.removeEventListener('resize', updateMenuHeight)
})

defineExpose({
  handleClose: () => dropdown.value?.handleClose()
})
</script>

<style lang="scss" scoped>
@use './XTree/toolbar' as treeToolbar;

.tree-toolbar {
  @include treeToolbar.header;

  &:has(> .tree-collapse-trigger) {
    // Center the button over the root chevron, including its hit area.
    padding-inline-start: calc(
      var(--x-tree-body-inline-padding, 6px) + var(--x-tree-toggle-margin) +
        var(--x-tree-toggle-padding) + (var(--x-tree-toggle-icon-size) - var(--tree-tool-size)) / 2
    );
    gap: 2px;
  }

  > .tree-collapse-trigger {
    flex: none;
    --toggle-size: var(--tree-tool-size);
    border-radius: var(--list-corner-radius, 4px);
  }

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
    background-color: transparent;

    &:not(.is-disabled):is(:hover, .is-search-open) {
      color: var(--el-text-color-primary);
      background-color: var(--tree-hover-bg);
    }

    &:focus-visible {
      outline: 2px solid var(--el-color-primary);
      outline-offset: -2px;
    }

    &.is-focus-returned:focus,
    &[data-shortcut-focus]:focus {
      outline: none;
    }

    &.is-active {
      color: var(--tree-active-color);
      background-color: var(--tree-active-bg);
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
@use '@/styles/dropdown-menu' as menu;
@use '@/styles/mixin';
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

:is(.x-tree__body, .z-tree__body) {
  position: relative;

  > .tree-loading {
    position: absolute;
    inset: 0;
    z-index: 1;
    display: grid;
    place-items: center;
    color: var(--tree-muted-color);
    background: var(--el-mask-color);

    &::after {
      @include treeToolbar.loading-ring;
      content: '';
      position: relative;
      top: -10%;
    }
  }
}

.tree-panel,
.x-tree {
  --x-tree-icon-size: 14px;
  --x-tree-toggle-icon-size: 8px;
  --x-tree-toggle-margin: 4px;
  --x-tree-toggle-padding: 5px;
  --x-tree-icon-gap: 10px;
  --tree-row-action-gap: 25px;
  // Align the narrower right-facing tip with the edge of the down chevron.
  --tree-chevron-offset: 1.625px;
}

.tree-panel,
.x-tree,
.tree-table-content,
.x-tree-tools-popper {
  @include menu.colors;
  --tree-text-color: var(--dropdown-text-color);
  --tree-muted-color: var(--dropdown-muted-color);
  --tree-chevron-color: #848d97;
  --tree-hover-bg: rgba(129, 139, 152, 0.1);
  --tree-font-family: #{menu.$font-family};
  --tree-tool-size: 28px;
  --tree-search-height: 26px;
  --tree-title-size: 13px;
  --tree-font-size: #{menu.$font-size};

  html.dark & {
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
  @include menu.panel;
  --tree-menu-padding-y: #{menu.$padding-y};
  min-width: 148px;
  width: max-content;
  max-width: min(350px, calc(100vw - 16px));

  &.el-zoom-in-top-leave-active {
    transition-duration: 0s;
  }

  // Submenus size to their own labels, controls and optional preview.
  &.tree-settings-submenu-popper {
    min-width: 0;

    // Match the space before the checkbox in a four-character primary menu row.
    .x-tree-settings__radio.el-checkbox {
      gap: menu.$control-gap;

      .el-checkbox__label {
        gap: 8px;
      }
    }
  }

  &.tree-settings-popper:not(:lang(zh)):has(.x-tree-settings__radio[aria-description]) {
    min-width: min(224px, calc(100vw - 16px));
  }

  &:is(ul),
  &.x-tree-context-menu,
  .el-dropdown-menu {
    // Rows and dividers share the same horizontal inset.
    padding: menu.$padding-y menu.$padding-x;
  }
  .el-dropdown-menu {
    background: transparent;
  }
  .x-tree-context-menu__item,
  .x-tree-settings__radio {
    @include mixin.dropdown-item;
  }

  .el-dropdown-menu__item,
  .x-tree-context-menu__item,
  .x-tree-settings__radio {
    display: flex;
    align-items: center;
    box-sizing: border-box;
    min-width: 0;
    width: 100%;
    height: auto;
    min-height: menu.$row-height;
    gap: 8px;
    margin: 0;
    padding: menu.$padding-y menu.$item-inset;
    color: var(--tree-text-color);
    background: transparent;
    font: 400 var(--tree-font-size)/1.5 var(--tree-font-family);
    white-space: normal;
    overflow-wrap: anywhere;
    cursor: pointer;
    outline: none;

    &:not(.is-disabled):is(
        :active,
        [role='menu']:not([data-keyboard]) *:hover,
        [role='menu'][data-keyboard] *:focus-within
      ) {
      color: var(--tree-text-color);
      background: var(--dropdown-item-bg);

      .tree-menu__external-icon {
        visibility: visible;
      }

      &.is-danger {
        color: var(--el-color-danger);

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
  .x-tree-tools__shortcut {
    margin-left: auto;
  }

  .x-tree-tools__arrow {
    font-size: 11px;
  }

  // Leave the leading column to the option icon when one is present.
  .x-tree-tools__check:has(+ .x-tree-tools__icon) {
    order: 1;
    margin-left: auto;
  }

  .el-dropdown-menu__item:has(> .x-tree-tools__check),
  .x-tree-settings__radio.el-radio {
    --tree-text-color: var(--el-text-color-regular);
    gap: 10px;
  }

  .el-dropdown-menu__item:not(.is-active, .is-selected) > .x-tree-tools__check,
  .x-tree-settings__radio:not(.is-checked) .x-tree-tools__check {
    visibility: hidden;
  }

  .x-tree-tools__divider {
    @include menu.divider;

    &.is-muted {
      opacity: 0.6;
    }
  }

  .x-tree-tools__menu--primary > .x-tree-tools__divider:not(.is-section),
  .x-tree-settings__title:first-child + .x-tree-tools__divider,
  .x-tree-tools__divider:first-child {
    display: none;
  }

  .x-tree-settings__title {
    @include menu.heading;
    color: var(--tree-muted-color);
  }

  .x-tree-settings__radio-list {
    margin: 0;
    padding: 0;
    list-style: none;

    .el-radio-group,
    .el-checkbox-group {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      width: 100%;
    }
  }

  .x-tree-settings__radio {
    .el-radio__label,
    .el-checkbox__label {
      display: flex;
      align-items: center;
      gap: inherit;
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

    .el-checkbox__input {
      order: 1;
      // Center the 14px checkbox in the trailing 16px column.
      margin-right: 1px;
    }

    .el-checkbox__inner {
      width: 14px !important;
      height: 14px !important;
    }
  }
}
</style>
