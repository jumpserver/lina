<template>
  <div
    :class="{ 'tab-page-inline-tabs': inline }"
    ref="tabNav"
    class="page-submenu"
    @keydown.capture="handleTabArrow"
  >
    <el-tabs
      ref="tabs"
      :model-value="active"
      @update:model-value="$emit('update:active', $event)"
      class="tab-page-tabs"
      :class="{
        'has-menu-selection': moreActive,
        'is-single': visibleTabCount === 1 || items.length === 1
      }"
      :before-leave="beforeLeave"
      @tab-click="onClick"
    >
      <template v-for="item in displayTabs" :key="item.name">
        <el-tab-pane :disabled="item.disabled || item.overflow" :name="item.name">
          <template #label>
            <div
              class="tab-page-submenu-item-wrapper"
              :class="{
                'is-overflow-tab': item.overflow,
                'has-tab-help': item.hasHelp
              }"
            >
              <Icon v-if="item.icon" :icon="item.icon" class="pre-icon" />
              <span class="tab-page-label" :data-label="item.label">{{ item.label }}</span>
              <slot :tab="item.name" name="badge" />
              <button
                v-if="item.active && item.hasHelp && !item.overflow"
                v-button-tooltip="helpAction"
                v-bind="helpButtonAttrs"
                class="tab-help-toggle"
                :aria-label="`${item.title} ${$t('Tip')}`"
                @click.stop="toggleHelp()"
                @keydown.left.right.up.down.stop
              >
                <svg-icon icon-class="page-info" />
              </button>
            </div>
          </template>
        </el-tab-pane>
      </template>
    </el-tabs>
    <el-dropdown
      v-if="hasOverflow"
      ref="tabMore"
      class="tab-page-more"
      v-bind="moreMenuProps"
      :hide-on-click="false"
      popper-class="tab-page-more-menu"
      size="default"
      trigger="click"
      @command="selectTab"
      @visible-change="onMoreVisibility"
    >
      <button
        class="tab-page-more__trigger"
        :class="{ 'is-active': moreActive }"
        :aria-label="moreActive ? `${$t('More')} ${activeTabItem?.title}` : undefined"
        type="button"
      >
        <span class="tab-page-label">{{ $t('More') }}</span>
      </button>
      <template #dropdown>
        <el-dropdown-menu @pointerleave="closeMoreOnMouseLeave">
          <el-dropdown-item
            v-for="item in hiddenTabs"
            :key="item.name"
            :command="item.name"
            :disabled="item.disabled"
            :aria-current="item.active ? 'page' : undefined"
            @keydown.right.capture="focusMenuHelp"
          >
            <span class="tab-page-more__item" :class="{ 'is-active': item.active }">
              <Icon v-if="item.icon" :icon="item.icon" class="pre-icon" />
              <span class="tab-page-label">{{ item.label }}</span>
              <slot :tab="item.name" name="badge" />
              <button
                v-if="item.active && item.hasHelp"
                v-button-tooltip="helpAction"
                v-bind="helpButtonAttrs"
                class="tab-help-toggle"
                :aria-label="`${item.title} ${$t('Tip')}`"
                @click.stop="toggleHelp()"
                @keydown.enter.space.stop
              >
                <svg-icon icon-class="page-info" />
              </button>
            </span>
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>
  </div>
</template>

<script>
import { focusFromShortcut } from '@/components/Settings/inputModality'
import { adjacentTab } from './tabShortcut'
import { rowActionMenuProps } from '@/components/Table/actionMenu'
import Icon from '@/components/Widgets/Icon'
import { tabIcon } from './tabIcons'

export default {
  name: 'TabBar',
  components: { Icon },
  props: {
    items: { type: Array, required: true },
    active: { type: String, required: true },
    inline: Boolean,
    pageArrows: Boolean,
    selectTab: { type: Function, required: true },
    beforeTabLeave: Function,
    helpAction: String,
    helpButtonAttrs: Object,
    toggleHelp: Function
  },
  emits: ['update:active', 'tab-click'],
  data() {
    return {
      navigationActive: true,
      ownerPath: this.$route.path,
      visibleTabCount: null,
      tabRowWidth: 0,
      tabOverflowObserver: null,
      tabOverflowFrame: null
    }
  },
  computed: {
    activeTabItem() {
      return this.items.find((item) => item.name === this.active)
    },
    moreMenuProps() {
      return rowActionMenuProps
    },
    hasOverflow() {
      return this.visibleTabCount !== null && this.visibleTabCount < this.items.length
    },
    moreActive() {
      return (
        this.hasOverflow &&
        this.visibleTabCount > 0 &&
        this.hiddenTabs.some((item) => item.name === this.active)
      )
    },
    displayTabs() {
      return this.items.map((item, index) => ({
        ...item,
        icon: item.icon || tabIcon(item.name),
        active: item.name === this.active,
        overflow: this.hasOverflow && index >= this.visibleTabCount
      }))
    },
    hiddenTabs() {
      return this.displayTabs.filter((item) => item.overflow)
    }
  },
  watch: {
    items: 'scheduleTabOverflow',
    active: 'scheduleTabOverflow',
    hasOverflow(visible) {
      if (!visible) this.onMoreVisibility(false)
    }
  },
  mounted() {
    this.observeTabOverflow()
  },
  activated() {
    this.navigationActive = true
    this.observeTabOverflow()
  },
  deactivated() {
    this.navigationActive = false
    this.stopObservingTabOverflow()
  },
  beforeUnmount() {
    this.navigationActive = false
    this.stopObservingTabOverflow()
  },
  methods: {
    onClick(pane) {
      if (!this.inline) return this.$emit('tab-click', pane)
      return this.selectTab(pane.paneName)
    },
    beforeLeave(name) {
      // Route-backed headings reflect only accepted navigation, including Back and Forward.
      if (this.inline) return name === this.active
      return this.beforeTabLeave?.(name) ?? true
    },
    async observeTabOverflow() {
      await this.$nextTick()
      if (!this.navigationActive || this.tabOverflowObserver) return
      const nav = this.$refs.tabNav
      if (!nav) return
      if (this.pageArrows) {
        document.addEventListener('keydown', this.handlePageArrow, true)
      }
      this.tabOverflowObserver = new ResizeObserver(this.scheduleTabOverflow)
      this.tabOverflowObserver.observe(nav)
      // Label changes (badges, locale) resize the list without resizing the bar.
      const list = this.$refs.tabs?.tabNavRef?.tabListRef
      if (list) this.tabOverflowObserver.observe(list)
      this.scheduleTabOverflow()
    },
    scheduleTabOverflow() {
      if (!this.navigationActive || !this.$refs.tabNav || this.tabOverflowFrame !== null) return
      this.tabOverflowFrame = requestAnimationFrame(() => {
        this.tabOverflowFrame = null
        this.updateTabOverflow()
      })
    },
    updateTabOverflow() {
      const { tabNav, tabs, tabMore } = this.$refs
      const list = tabs?.tabNavRef?.tabListRef
      if (!this.navigationActive) return
      if (!tabNav?.isConnected || !list?.isConnected) return
      const items = [...list.querySelectorAll('[role="tab"]')]
      if (!items.length) return
      const available = tabNav.getBoundingClientRect().width
      if (!available) return

      // Help fits in the gap between tabs. Only the last visible tab needs room at the edge.
      const style = getComputedStyle(list)
      const gap = parseFloat(style.columnGap)
      const helpWidth = parseFloat(style.getPropertyValue('--tab-help-width'))
      let total = -gap
      const required = items.map((item) => {
        const label = item.querySelector('.tab-page-label')
        total += gap + item.getBoundingClientRect().width + label.scrollWidth - label.clientWidth
        return total + (item.querySelector('.has-tab-help') ? helpWidth : 0)
      })

      // A change in label width alone should not move the selection out of More.
      const keepMenu = this.moreActive && available <= this.tabRowWidth
      this.tabRowWidth = available
      if (items.length === 1 || (!keepMenu && required.at(-1) <= available)) {
        this.visibleTabCount = null
        return
      }
      if (!tabMore) {
        // Measure the translated More button and its divider after they mount.
        this.visibleTabCount = 0
        this.$nextTick(this.updateTabOverflow)
        return
      }

      const room = available - tabMore.$el.getBoundingClientRect().width
      const firstHidden = required.findIndex((width) => width > room)
      const count = firstHidden === -1 ? items.length : Math.max(1, firstHidden)
      this.visibleTabCount = keepMenu ? Math.min(count, this.visibleTabCount) : count
    },
    onMoreVisibility(visible) {
      if (typeof document === 'undefined') return
      if (visible) document.addEventListener('pointerdown', this.closeMoreOnTouch, true)
      else document.removeEventListener('pointerdown', this.closeMoreOnTouch, true)
    },
    closeMoreOnTouch({ pointerType, target }) {
      // WebKit may skip click events on static text outside a dropdown.
      const more = this.$refs.tabMore
      if (pointerType !== 'touch' || !more || more.$el.contains(target)) return
      if (!more.contentRef?.closest('.tab-page-more-menu')?.contains(target)) more.handleClose()
    },
    closeMoreOnMouseLeave({ pointerType }) {
      // Touch pointers leave the menu after every tap.
      if (pointerType === 'mouse') this.$refs.tabMore?.handleClose()
    },
    handlePageArrow(event) {
      const { key, target } = event
      if (key !== 'ArrowLeft' && key !== 'ArrowRight') return
      if (this.$route.path !== this.ownerPath) return
      // Focused sidebar links reserve the arrow keys for tree navigation.
      if (target === document.body || target === document.documentElement) {
        return this.stepTab(event)
      }
    },
    handleTabArrow(event) {
      const { key, target } = event
      const onTab = target.matches('[role="tab"]')
      if (!onTab && !target.matches('.tab-page-more__trigger[aria-expanded="false"]')) return
      if (
        key !== 'ArrowLeft' &&
        key !== 'ArrowRight' &&
        !(onTab && (key === 'ArrowUp' || key === 'ArrowDown'))
      ) {
        return
      }
      // Element Plus only cycles through visible panes, skipping the tabs in More.
      event.stopPropagation()
      return this.stepTab(event)
    },
    async stepTab(event) {
      const { target } = event
      const nav = this.$refs.tabNav
      if (!this.navigationActive) return
      const next = adjacentTab(event, nav, this.displayTabs, this.active, this.moreActive)
      if (!next) return
      await this.selectTab(next.name)
      await this.$nextTick()
      // A route guard may cancel navigation or move focus to another control.
      if (!this.navigationActive || this.active !== next.name || this.$refs.tabNav !== nav) {
        return
      }
      if (document.activeElement !== target && document.activeElement !== document.body) return
      focusFromShortcut(
        nav.querySelector(
          this.moreActive ? '.tab-page-more__trigger' : '.el-tabs__item.is-active:not(.is-disabled)'
        )
      )
    },
    focusMenuHelp(event) {
      const button = event.currentTarget.querySelector('.tab-help-toggle')
      if (!button || event.target === button) return
      event.stopPropagation()
      button.focus()
    },
    stopObservingTabOverflow() {
      if (typeof document !== 'undefined') {
        document.removeEventListener('keydown', this.handlePageArrow, true)
      }
      this.onMoreVisibility(false)
      this.$refs.tabMore?.handleClose()
      this.tabOverflowObserver?.disconnect()
      this.tabOverflowObserver = null
      if (this.tabOverflowFrame !== null) cancelAnimationFrame(this.tabOverflowFrame)
      this.tabOverflowFrame = null
    }
  }
}
</script>

<style lang="scss" scoped>
.page-submenu,
.tab-page-more__item {
  --tab-indicator-size: 2px;
  --tab-page-item-color: var(--page-heading-icon-color);
}

// Keep inactive labels a little darker than their leading icons.
html:not(.dark) .page-submenu :deep(.el-tabs__item:not(.is-active, .is-disabled)),
html:not(.dark) .tab-page-more__trigger:not(.is-active),
html:not(.dark) .el-dropdown-menu__item:not(.is-disabled) > .tab-page-more__item:not(.is-active) {
  @supports (color: color-mix(in srgb, black, white)) {
    --tab-page-item-color: color-mix(
      in srgb,
      var(--el-text-color-primary) 60%,
      var(--el-text-color-regular)
    );
  }

  .tab-page-label {
    color: var(--page-nav-text-color);
  }
}

.page-submenu {
  --el-tabs-header-height: var(--tab-page-header-height, 34px);
  --tab-more-item-height: 34px;
  --tab-page-navigation-background-color: var(--page-background-color, #fff);
  --tab-bar-overhang: 8px;
  --tab-help-width: 22px;
  display: flex;
  flex: 0 0 auto;
  align-items: stretch;
  min-width: 0;
  margin-inline: var(--tab-page-inline-padding, var(--page-inline-padding, 20px));
  background-color: var(--tab-page-navigation-background-color);

  > .tab-page-tabs {
    flex: 1 1 0;
    min-width: 0;
    container-type: inline-size;
  }

  // Keep the intrinsic tab widths available for measurement without a scrollable strip.
  :deep(.el-tabs__nav-scroll) {
    flex: none;
    overflow: visible;
  }
}

.tab-page-more {
  flex: none;
  align-self: center;
  align-items: center;
  margin-top: var(--tab-more-offset, 0px);

  &::before {
    content: '';
    flex: none;
    align-self: center;
    width: 1px;
    height: 22px;
    margin: 0 var(--tab-page-divider-gap);
    border-radius: 1px;
    background-color: var(--el-border-color);
  }
}

.tab-page-more__trigger {
  --tab-more-inset: calc(
    (
        var(--tab-more-item-height) - var(--tab-page-header-height, 34px) +
          var(--tab-more-offset, 0px)
      ) /
      2
  );
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: var(--tab-more-item-height);
  padding: 0 12px;
  color: var(--tab-page-item-color);
  background-color: transparent;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  cursor: pointer;
  font: inherit;
  font-size: 13px;
  font-weight: 400;
  white-space: nowrap;
  -webkit-tap-highlight-color: transparent;

  &.is-active::before {
    content: '';
    position: absolute;
    inset-inline: 0;
    bottom: var(--tab-more-inset);
    height: var(--tab-indicator-size);
    background-color: var(--el-color-primary);
    border-radius: 3px;
  }

  &::after {
    content: '';
    margin-top: 1px;
    border-inline: 3px solid transparent;
    border-top: 4px solid var(--el-text-color-secondary);
  }

  // Keep the full row clickable while Popper measures its 4px gap from the painted button.
  .tab-page-label::before {
    content: '';
    position: absolute;
    inset: calc(var(--tab-more-inset) - var(--tab-more-offset, 0px)) 0 var(--tab-more-inset);
  }

  @media (hover: hover) and (pointer: fine) {
    &:hover {
      background-color: var(--page-heading-hover-bg);

      &::after {
        border-top-color: var(--page-heading-title-color);
      }
    }
  }

  &.is-active,
  &:active,
  &:focus-visible,
  &[aria-expanded='true'] {
    background-color: var(--page-heading-hover-bg);
  }

  &:focus {
    outline: none;
  }
}

// Measure both font weights so selecting a tab never moves its neighbors.
.tab-page-label[data-label]::after {
  content: attr(data-label);
  display: block;
  height: 0;
  font-weight: var(--page-heading-font-weight);
  visibility: hidden;
}

.page-submenu :deep(.el-tabs__header) {
  display: flex;
  align-items: stretch;
  height: var(--tab-page-header-height, 34px);
  min-height: var(--tab-page-header-height, 34px);
  margin: 0;
  padding: 0;
  box-sizing: border-box;
  background-color: var(--tab-page-navigation-background-color);
  border: 0;
}

.page-submenu :deep(.el-tabs__nav-wrap),
.page-submenu :deep(.el-tabs__nav-scroll),
.page-submenu :deep(.el-tabs__nav) {
  display: flex;
  align-items: stretch;
  background-color: var(--tab-page-navigation-background-color);
}

.page-submenu :deep(.el-tabs__nav-wrap.is-top) {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  overflow: clip;
  margin: 0;
  border: 0;

  &::after {
    display: none;
  }
}

.page-submenu :deep(.el-tabs__header .el-tabs__nav) {
  position: relative;
  z-index: 2;
  // Leave 40px between tab contents, including the inset on both sides.
  gap: calc(40px - 2 * var(--tab-label-inset));
  border: 0;
  border-radius: 0;
}

.page-submenu :deep(.el-tabs__active-bar) {
  z-index: 3;
  bottom: 0;
  display: block;
  height: var(--tab-indicator-size);
  background-color: transparent;
  transition: transform 240ms cubic-bezier(0.4, 0, 0.2, 1);

  &::before {
    content: '';
    position: absolute;
    inset: 0 calc(-1 * var(--tab-bar-overhang));
    // Balance the whitespace inside the leading SVG against the label's visible edge.
    inset-inline-end: calc(-1 * var(--tab-bar-overhang) - 1px);
    background-color: var(--el-color-primary);
    border-radius: 3px;
  }
}

// Only touch tabs include the help icon. Its layout width includes trailing space.
@media (hover: none), (pointer: coarse) {
  .tab-page-tabs:has(.tab-help-toggle) :deep(.el-tabs__active-bar)::before {
    inset-inline-end: calc(1px - var(--tab-bar-overhang) - var(--tab-help-width));
  }
}

.tab-page-tabs.has-menu-selection :deep(.el-tabs__active-bar) {
  visibility: hidden;
}

.tab-page-tabs.is-single :deep(.el-tabs__item:not(:has(> .is-overflow-tab))) {
  max-width: 100cqw;

  &:has(.has-tab-help) {
    max-width: calc(100cqw - var(--tab-help-width));
  }

  .tab-page-label {
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
}

.tab-page-more__trigger.is-active .tab-page-label {
  color: var(--page-heading-title-color);
}

.tab-page-more__item.is-active,
.page-submenu :deep(.el-tabs__item.is-active) {
  .tab-page-label {
    color: var(--page-heading-title-color);
    font-weight: var(--page-heading-font-weight);
  }
}

.page-submenu :deep(.el-tabs__header .el-tabs__item),
.page-submenu :deep(.el-tabs__header .el-tabs__item.is-top) {
  position: relative;
  display: inline-flex;
  align-items: center;
  height: var(--tab-page-header-height, 34px);
  margin-top: 0;
  padding: 0 var(--tab-label-inset);
  font-size: var(--page-nav-font-size);
  font-weight: var(--page-nav-font-weight);
  color: var(--tab-page-item-color);
  background-color: var(--tab-page-navigation-background-color);
  border: 0;
  border-radius: 0;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition: color 120ms ease;

  // Off-row tabs retain their natural width but take no space or keyboard focus.
  &:has(> .is-overflow-tab) {
    position: absolute;
    inset-inline-end: 100%;
    width: max-content;
    visibility: hidden;
  }

  &.is-active {
    z-index: 2;
    background-color: transparent;
    box-shadow: none;
  }

  &:focus-visible {
    outline: none;
    background-color: var(--page-heading-hover-bg);
    box-shadow: none;
  }

  &[data-shortcut-focus]:focus {
    outline: none;
    box-shadow: none;
  }

  .pre-icon {
    width: 1em;
    height: 1em;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: 0 0 1em;
    font-size: var(--page-heading-icon-size);
    line-height: 1;
    vertical-align: middle;

    opacity: 0.75;

    > .fa,
    > .el-icon,
    > .svg-icon,
    > svg {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      height: 100%;
      line-height: 1;
      vertical-align: middle;
    }
  }

  &.is-disabled {
    cursor: not-allowed;

    &:hover {
      color: #c0c4cc;
    }
  }
}

.page-submenu :deep(.el-tabs__header .el-tabs__item + .el-tabs__item) {
  margin-left: 0;
}

// Add to the 6px flex gap only before the label, leaving badges and help unchanged.
.pre-icon + .tab-page-label {
  margin-inline-start: calc(var(--page-heading-icon-gap) - 6px);
}

// Float the active icon in the existing gap. Dropdown items still use normal flow.
.tab-page-submenu-item-wrapper > .tab-help-toggle {
  position: absolute;
  inset-inline-start: calc(100% + 6px);
}

.tab-help-toggle {
  margin-inline: -4px;
  outline-offset: -2px;
}

@media (hover: hover) and (pointer: fine) {
  .tab-page-submenu-item-wrapper {
    // Expand the active name without affecting tab measurements or the leading icon.
    &:has(> .tab-help-toggle) > .tab-page-label {
      position: relative;

      &::before {
        content: '';
        position: absolute;
        inset: -8px -6px;
      }
    }

    // Keep the icon reachable from the gap, even before the name has been hovered.
    > .tab-help-toggle::before {
      content: '';
      position: absolute;
      inset: -4px -4px -4px 0;
    }

    .tab-page-label:not(:hover) ~ .tab-help-toggle:not(:hover, :focus-visible) {
      opacity: 0;
    }
  }
}

.page-submenu :deep(.tab-page-submenu-item-wrapper) {
  position: relative;
  isolation: isolate;
  display: inline-flex;
  min-width: 0;
  align-items: center;
  gap: 6px;
  height: 100%;
  padding: 0;
  line-height: 1;
}

.page-submenu :deep(.el-tabs__item:not(.is-active, .is-disabled)) {
  cursor: pointer;

  // Paint feedback behind the label without changing the width used for overflow detection.
  .tab-page-submenu-item-wrapper::before {
    content: '';
    position: absolute;
    inset: 1px calc(-1 * var(--tab-label-inset)) 0;
    z-index: -1;
    height: var(--tab-more-item-height);
    max-height: calc(100% - 4px);
    margin-block: auto;
    border-radius: var(--list-corner-radius, 4px);
    pointer-events: none;
    transition: background-color 120ms ease;
  }

  @media (hover: hover) and (pointer: fine) {
    &:hover .tab-page-submenu-item-wrapper::before {
      background-color: var(--page-heading-hover-bg);
    }
  }

  &:active .tab-page-submenu-item-wrapper::before {
    background-color: var(--page-heading-hover-bg);
    transition-duration: 0s;
  }
}

.page-submenu :deep(.el-tabs__nav-wrap) {
  position: static;
}

.page-submenu {
  --tab-label-inset: var(--page-heading-icon-inset);
  --tab-page-divider-gap: 18px;
  @media (max-width: 1200px) {
    --tab-page-divider-gap: 12px;
  }
  @media (max-width: 560px) {
    --tab-page-divider-gap: 7px;
  }

  &.tab-page-inline-tabs {
    --tab-page-header-height: calc(var(--page-heading-height) - 1px);
    --tab-more-offset: 1px;
    --tab-page-inline-padding: 0px;
    flex: 1 1 auto;

    :deep(.el-tabs__item.is-active .pre-icon) {
      color: var(--page-heading-title-color);
      font-weight: var(--page-heading-font-weight);
      opacity: 1;
      filter: drop-shadow(0 0 0 currentColor);
    }
  }
}
.fa {
  margin-right: 2px;
}
</style>

<style lang="scss">
.tab-page-more-menu {
  --tab-more-item-height: 30px;
  --dropdown-pressed-bg: var(--dropdown-hover-bg);

  .el-dropdown-menu {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: max-content;
    max-width: calc(100vw - 18px);
    max-height: min(60vh, 420px);
    padding: 4px;
    overflow: auto;
  }

  .el-dropdown-menu__item {
    position: relative;
    min-height: var(--tab-more-item-height);
    // Inset only the fill, keeping the content and full-width hit area in place.
    padding: 0 15px;
    border-inline: 2px solid transparent;
    background-clip: padding-box;
    line-height: 18px;
    border-radius: calc(var(--list-corner-radius, 4px) + 2px) / var(--list-corner-radius, 4px);
  }

  .tab-page-more__item {
    display: inline-flex;
    flex: 1 1 auto;
    align-items: center;
    gap: 6px;
    min-width: 0;
    white-space: nowrap;
    font-size: 13px;
    font-weight: 400;
    color: var(--tab-page-item-color);

    &.is-active::before {
      content: '';
      position: absolute;
      inset-block: 4px;
      inset-inline-start: calc(-2px - var(--tab-indicator-size));
      width: var(--tab-indicator-size);
      border-radius: 3px;
      background-color: var(--el-color-primary);
    }
  }

  .is-disabled .tab-page-more__item {
    color: var(--el-text-color-disabled);
  }

  .pre-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    width: 1em;
    height: 1em;
    font-size: var(--page-heading-icon-size);

    opacity: 0.75;

    i {
      margin-right: 0;
    }
  }
}
</style>
