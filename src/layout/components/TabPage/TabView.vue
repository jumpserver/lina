<template>
  <div ref="tabNav" class="page-submenu">
    <button
      v-if="hasOverflow"
      class="tab-page-arrow"
      type="button"
      :aria-label="$t('PagePrev')"
      :disabled="atTabStart"
      @click="scrollTabs(-1)"
    >
      <el-icon><svg-icon icon-class="tree-chevron" class="tab-page-arrow__left" /></el-icon>
    </button>
    <el-tabs
      ref="tabs"
      :model-value="modelValue"
      @update:model-value="$emit('update:modelValue', $event)"
      class="tab-page-tabs"
      :class="{ 'has-overflow': hasOverflow, 'has-more': showTabMore }"
      :style="tabFadeStyle"
      :before-leave="beforeLeave"
      @tab-click="$emit('tab-click', $event)"
      @keydown.left.right.up.down.exact.prevent
      @scroll.capture.passive="onTabScroll"
      @wheel.capture.passive="cancelTabAnimation"
      @touchstart.passive="startTabTouch"
      @touchend.passive="endTabTouch"
      @touchcancel.passive="endTabTouch"
    >
      <template v-for="item in tabs" :key="item.name">
        <el-tab-pane :disabled="item.disabled" :name="item.name">
          <template #label>
            <div class="tab-page-submenu-item-wrapper">
              <Icon v-if="item.icon" :icon="item.icon" class="pre-icon" />
              {{ toSentenceCase(item.title) }}
              <slot :tab="item.name" name="badge" />
              <el-tooltip
                v-if="item.helpTip"
                :show-after="500"
                effect="dark"
                placement="bottom"
                popper-class="tab-page-help-tip"
              >
                <template #content>
                  <div v-sanitize="item.helpTip" />
                </template>
                <span>
                  <el-button class="help-msg-btn">
                    <el-icon><InfoFilled /></el-icon>
                  </el-button>
                </span>
              </el-tooltip>
            </div>
          </template>
        </el-tab-pane>
      </template>
    </el-tabs>
    <el-dropdown
      v-if="hasOverflow"
      ref="tabMore"
      class="tab-page-more"
      :class="{ 'is-hidden': !showTabMore }"
      placement="bottom-end"
      popper-class="tab-page-more-menu"
      :popper-options="moreMenuOptions"
      size="default"
      trigger="click"
      @command="$emit('overflow-select', $event)"
      @visible-change="$event && updateHiddenTabs()"
    >
      <button
        :aria-label="$t('More')"
        :title="$t('More')"
        class="tab-page-more__trigger"
        type="button"
      >
        <el-icon><MoreFilled /></el-icon>
      </button>
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item
            v-for="item in hiddenTabs"
            :key="item.name"
            :command="item.name"
            :disabled="item.disabled"
          >
            <span class="tab-page-more__item">
              <Icon v-if="item.icon" :icon="item.icon" class="pre-icon" />
              {{ toSentenceCase(item.title) }}
              <slot :tab="item.name" name="badge" />
            </span>
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>
    <button
      v-if="hasOverflow"
      class="tab-page-arrow"
      type="button"
      :aria-label="$t('PageNext')"
      :disabled="atTabEnd"
      @click="scrollTabs(1)"
    >
      <el-icon><svg-icon icon-class="tree-chevron" /></el-icon>
    </button>
  </div>
</template>

<script>
import Icon from '@/components/Widgets/Icon'
import { toSentenceCase } from '@/utils/common/index'

const TAB_FADE_WIDTH = 28

export default {
  name: 'TabView',
  components: { Icon },
  props: {
    tabs: { type: Array, required: true },
    modelValue: { type: String, required: true },
    beforeLeave: Function
  },
  emits: ['update:modelValue', 'tab-click', 'overflow-select'],
  data() {
    return {
      toSentenceCase,
      navigationActive: true,
      hasOverflow: false,
      hiddenNames: [],
      moreMenuOptions: {
        modifiers: [{ name: 'offset', options: { offset: [0, 2] } }]
      },
      atTabStart: true,
      atTabEnd: false,
      tabFadeWidth: TAB_FADE_WIDTH,
      tabScrolling: false,
      tabTouching: false,
      tabScrollTimer: null,
      tabAnimationFrame: null,
      tabOverflowObserver: null,
      tabOverflowFrame: null
    }
  },
  computed: {
    showTabMore() {
      return this.hasOverflow && !this.atTabEnd && !this.tabScrolling
    },
    tabFadeStyle() {
      if (!this.hasOverflow) return
      return {
        '--tab-fade-left': this.atTabStart ? '0px' : `${this.tabFadeWidth}px`,
        '--tab-fade-right': this.atTabEnd ? '0px' : `${this.tabFadeWidth}px`
      }
    },
    hiddenTabs() {
      return this.tabs.filter((item) => this.hiddenNames.includes(item.name))
    }
  },
  watch: {
    modelValue: 'scheduleTabOverflow',
    tabs: 'scheduleTabOverflow',
    showTabMore(visible) {
      // The dropdown is teleported and stays open even when its trigger is hidden.
      if (!visible) this.$refs.tabMore?.handleClose()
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
    async observeTabOverflow() {
      // Deferred Teleport mounts the menu tabs after the parent's mounted hook.
      await this.$nextTick()
      if (!this.navigationActive || this.tabOverflowObserver) return
      const nav = this.$refs.tabNav
      if (!nav) return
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
    getTabViewport() {
      return this.$refs.tabs?.$el.querySelector('.el-tabs__nav-wrap')
    },
    updateTabOverflow() {
      const { tabNav, tabs } = this.$refs
      const list = tabs?.tabNavRef?.tabListRef
      const viewport = this.getTabViewport()
      if (!this.navigationActive || !tabNav || !list || !viewport) return
      const width = list.getBoundingClientRect().width
      if (!width) return
      const overflow = width > tabNav.getBoundingClientRect().width
      if (overflow !== this.hasOverflow) {
        this.hasOverflow = overflow
        if (overflow) this.$nextTick(this.updateTabOverflow)
        return
      }
      if (!overflow) return

      // Reveal a selected tab without snapping the strip after a manual swipe.
      this.cancelTabAnimation()
      this.updateTabEdges(viewport)
      const active = list.querySelector('.el-tabs__item.is-active')
      if (!active) return
      // On narrow screens the selected tab and More take priority over the edge fades.
      const rect = active.getBoundingClientRect()
      const spare = viewport.clientWidth - this.$refs.tabMore.$el.offsetWidth - rect.width
      this.tabFadeWidth = Math.max(0, Math.min(TAB_FADE_WIDTH, Math.floor(spare / 2)))
      const { left, right } = this.visibleTabBounds(viewport)
      if (rect.left < left) viewport.scrollLeft += rect.left - left
      else if (rect.right > right) viewport.scrollLeft += rect.right - right
    },
    visibleTabBounds(viewport) {
      const { left, right } = viewport.getBoundingClientRect()
      // Keep the selected label clear of both fades and the More button at rest.
      return {
        left: this.atTabStart ? left : left + this.tabFadeWidth,
        right: this.atTabEnd
          ? right
          : right - this.$refs.tabMore.$el.offsetWidth - this.tabFadeWidth
      }
    },
    updateHiddenTabs() {
      const viewport = this.getTabViewport()
      if (!viewport) return
      const { left, right } = this.visibleTabBounds(viewport)
      this.hiddenNames = [...viewport.querySelectorAll('[role="tab"]')]
        .filter((item) => {
          // A tab is still readable when only its padding falls inside a fade.
          const rect = item.querySelector('.tab-page-submenu-item-wrapper').getBoundingClientRect()
          return rect.left < left - 1 || rect.right > right + 1
        })
        .map((item) => item.id.replace(/^tab-/, ''))
    },
    updateTabEdges(viewport) {
      this.atTabStart = viewport.scrollLeft <= 1
      this.atTabEnd = viewport.scrollLeft + viewport.clientWidth >= viewport.scrollWidth - 1
    },
    scrollTabs(direction) {
      const viewport = this.getTabViewport()
      if (!viewport) return
      this.cancelTabAnimation()
      const start = viewport.scrollLeft
      const distance = Math.min(96, viewport.clientWidth * 0.65)
      const max = viewport.scrollWidth - viewport.clientWidth
      const target = Math.max(0, Math.min(max, start + direction * distance))
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        viewport.scrollLeft = target
        return
      }
      // Only animate arrow clicks. Touch and trackpad scrolling stay native.
      const started = performance.now()
      const slide = (time) => {
        const t = Math.min(1, Math.max(0, (time - started) / 300))
        viewport.scrollLeft = start + (target - start) * t * t * (3 - 2 * t)
        this.tabAnimationFrame = t < 1 ? requestAnimationFrame(slide) : null
      }
      this.tabAnimationFrame = requestAnimationFrame(slide)
    },
    cancelTabAnimation() {
      if (this.tabAnimationFrame !== null) cancelAnimationFrame(this.tabAnimationFrame)
      this.tabAnimationFrame = null
    },
    startTabTouch() {
      this.cancelTabAnimation()
      this.tabTouching = true
      clearTimeout(this.tabScrollTimer)
    },
    endTabTouch() {
      this.tabTouching = false
      if (this.tabScrolling) this.scheduleTabScrollEnd()
    },
    onTabScroll({ target }) {
      if (!this.hasOverflow || !target.classList.contains('el-tabs__nav-wrap')) return
      this.updateTabEdges(target)
      this.tabScrolling = true
      if (!this.tabTouching) this.scheduleTabScrollEnd()
    },
    scheduleTabScrollEnd() {
      clearTimeout(this.tabScrollTimer)
      this.tabScrollTimer = setTimeout(() => {
        this.tabScrolling = false
      }, 120)
    },
    stopObservingTabOverflow() {
      this.cancelTabAnimation()
      clearTimeout(this.tabScrollTimer)
      this.tabTouching = false
      this.tabScrolling = false
      this.tabOverflowObserver?.disconnect()
      this.tabOverflowObserver = null
      if (this.tabOverflowFrame !== null) cancelAnimationFrame(this.tabOverflowFrame)
      this.tabOverflowFrame = null
    }
  }
}
</script>

<style lang="scss" scoped>
.page-submenu {
  --el-tabs-header-height: var(--tab-page-header-height, 34px);
  --tab-page-navigation-background-color: var(--page-background-color, #fff);
  --tab-more-width: 36px;
  --tab-press-size: 26px;
  --tab-bar-overhang: 8px;
  --tab-label-inset: var(--tab-bar-overhang);
  // Inactive labels sit between regular and primary text so they stay easy to read
  // while the bold active tab still stands out.
  --tab-page-item-color: color-mix(
    in srgb,
    var(--el-text-color-regular) 55%,
    var(--el-text-color-primary, #303133)
  );

  @supports not (color: color-mix(in srgb, black, white)) {
    --tab-page-item-color: var(--el-text-color-regular);
  }

  display: flex;
  flex: 0 0 auto;
  align-items: stretch;
  min-width: 0;
  margin-inline: var(--tab-page-inline-padding, var(--page-inline-padding, 20px));
  background-color: var(--tab-page-navigation-background-color);

  @media (hover: hover) and (pointer: fine) {
    --tab-label-inset: min(10px, var(--tab-page-item-padding, 18px));
  }

  > .tab-page-tabs {
    flex: 1 1 0;
    min-width: 0;

    &.has-overflow {
      mask-image: linear-gradient(
        to right,
        transparent,
        #000 var(--tab-fade-left),
        #000 calc(100% - var(--tab-fade-right)),
        transparent
      );
      mask-repeat: no-repeat;
    }

    &.has-more {
      mask-size: calc(100% - var(--tab-more-width)) 100%;
    }
  }

  // Keep Element Plus at the list's intrinsic width. Its parent handles native
  // horizontal scrolling, including momentum on iOS and trackpad input.
  :deep(.el-tabs__nav-scroll) {
    flex: none;
    overflow: visible;
  }
}

// Overlay More so hiding it never moves either arrow or resizes the scrollport.
.tab-page-more {
  margin-inline-start: calc(-1 * var(--tab-more-width));
  position: relative;
  z-index: 1;

  &.is-hidden {
    visibility: hidden;
  }
}

.tab-page-arrow,
.tab-page-more {
  flex: none;
}

.tab-page-arrow,
.tab-page-more__trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--tab-more-width);
  height: var(--tab-page-header-height, 34px);
  padding: 0;
  color: var(--tab-page-item-color);
  background: transparent;
  border: 0;
  border-radius: 4px;
  cursor: pointer;
  font: inherit;
  font-size: 16px;
  transition: color 120ms ease;
  -webkit-tap-highlight-color: transparent;

  // Keep the full-height touch target, but confine feedback to the icon.
  .el-icon {
    width: var(--tab-press-size);
    height: var(--tab-press-size);
    border-radius: var(--list-corner-radius, 4px);
    pointer-events: none;
    transition: background-color 120ms ease;
  }

  &:active:not(:disabled) .el-icon {
    background-color: var(--el-fill-color-light);
    transition-duration: 0s;
  }

  @media (hover: hover) and (pointer: fine) {
    &:hover:not(:disabled) {
      color: var(--el-text-color-primary, #303133);

      .el-icon {
        background-color: var(--el-fill-color-light);
      }
    }
  }

  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: -3px;
  }
}

.tab-page-more__trigger[aria-expanded='true'] {
  color: var(--el-text-color-primary, #303133);
}

.tab-page-arrow {
  width: 28px;
  font-size: 8px;

  .svg-icon {
    fill: none;
  }

  .tab-page-arrow__left {
    transform: scaleX(-1);
  }

  &:disabled {
    color: var(--el-text-color-disabled);
    cursor: default;
  }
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
  overflow: auto hidden;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
  margin: 0;
  border: 0;

  &::-webkit-scrollbar,
  &::after {
    display: none;
  }
}

.page-submenu :deep(.el-tabs__header .el-tabs__nav) {
  position: relative;
  z-index: 2;
  gap: 4px;
  border: 0;
  border-radius: 0;
}

.page-submenu :deep(.el-tabs__active-bar) {
  z-index: 3;
  bottom: 0;
  display: block;
  height: 2px;
  background-color: transparent;
  transition: transform 240ms cubic-bezier(0.4, 0, 0.2, 1);

  &::before {
    content: '';
    position: absolute;
    inset: 0 calc(-1 * var(--tab-bar-overhang));
    background-color: var(--el-color-primary);
    border-radius: 3px;
  }
}

.page-submenu :deep(.el-tabs__header .el-tabs__item),
.page-submenu :deep(.el-tabs__header .el-tabs__item.is-top) {
  position: relative;
  display: inline-flex;
  align-items: center;
  height: var(--tab-page-header-height, 34px);
  margin-top: 0;
  padding: 0 var(--tab-page-item-padding, 18px);
  font-size: 14px;
  font-weight: 400;
  color: var(--tab-page-item-color);
  background-color: var(--tab-page-navigation-background-color);
  border: 0;
  border-radius: 0;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition: color 120ms ease;

  @media (hover: hover) and (pointer: fine) {
    &:hover:not(.is-disabled) .tab-page-submenu-item-wrapper::before {
      background-color: var(--el-fill-color-light);
    }
  }

  &.is-active {
    z-index: 2;
    font-weight: 600;
    border: 0;
    border-radius: 4px 4px 0 0;
    box-shadow: none;
  }

  &.is-active,
  &:not(.is-disabled):hover {
    color: var(--el-text-color-primary, #303133);

    .pre-icon {
      opacity: 1;
    }
  }

  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: -3px;
    box-shadow: none;
  }

  // Hover darkens and emboldens the label. A stroke stands in for font-weight so the
  // tab width stays fixed and the active bar of a later tab does not drift.
  &:not(.is-active, .is-disabled):hover {
    -webkit-text-stroke: 0.4px currentColor;
    cursor: pointer;
  }

  .pre-icon {
    width: 1em;
    height: 1em;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: 0 0 1em;
    font-size: var(--tab-page-icon-size, 14px);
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

.page-submenu :deep(.el-tabs__nav > .el-tabs__active-bar + .el-tabs__item) {
  padding-left: var(--tab-label-inset);
}

.page-submenu :deep(.tab-page-submenu-item-wrapper) {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 100%;
  padding: 0;
  line-height: 1;

  // Paint behind the icon and label without changing the width used for overflow detection.
  @media (hover: hover) and (pointer: fine) {
    position: relative;
    isolation: isolate;

    &::before {
      content: '';
      position: absolute;
      inset: 1px calc(-1 * var(--tab-label-inset)) 0;
      z-index: -1;
      height: 34px;
      max-height: calc(100% - 4px);
      margin-block: auto;
      border-radius: var(--list-corner-radius, 4px);
      pointer-events: none;
      transition: background-color 120ms ease;
    }
  }
}

.page-submenu :deep(.el-tabs__item .el-tooltip__trigger),
.page-submenu :deep(.el-tabs__item .help-msg-btn) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 13px;
  height: 13px;
  min-height: 13px;
  padding: 0;
  border: none;
  background: transparent !important;
  box-shadow: none;
}

.page-submenu :deep(.el-tabs__item .help-msg-btn .el-icon),
.page-submenu :deep(.el-tabs__item .help-msg-btn .el-icon svg),
.page-submenu :deep(.el-tabs__item .el-tooltip__trigger .el-icon),
.page-submenu :deep(.el-tabs__item .el-tooltip__trigger .el-icon svg) {
  width: 13px;
  height: 13px;
  font-size: 13px;
  color: var(--color-info);
}

.page-submenu :deep(.el-tabs__nav-wrap) {
  position: static;
}

.fa {
  margin-right: 2px;
}
</style>

<style lang="scss">
.tab-page-help-tip {
  max-width: min(500px, calc(100vw - 24px));

  a {
    color: var(--color-link);
  }
}

// The dropdown teleports to <body>. Keep touch targets roomy on touchscreens.
.tab-page-more-menu {
  .el-dropdown-menu {
    min-width: 180px;
    max-height: min(60vh, 420px);
    padding: 4px;
    overflow-y: auto;
  }

  .el-dropdown-menu__item {
    min-height: 36px;
    padding: 0 12px;
    color: var(--el-text-color-regular);
    font-size: 14px;
    line-height: 20px;
    border-radius: 4px;

    &:not(.is-disabled):is(:hover, :focus) {
      color: var(--el-text-color-primary, #303133);
      background-color: var(--el-fill-color-light);
    }
  }

  .tab-page-more__item {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    white-space: nowrap;
  }

  .pre-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    width: 1em;
    height: 1em;
    font-size: 14px;
    opacity: 0.62;

    i {
      margin-right: 0;
    }
  }

  @media (hover: hover) and (pointer: fine) {
    .el-dropdown-menu {
      min-width: 160px;
    }

    .el-dropdown-menu__item {
      min-height: 34px;
      font-size: 13px;
    }
  }
}
</style>
