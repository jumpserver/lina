<template>
  <Page
    v-bind="$attrs"
    :class="{ 'has-tab-navigation': showTabNavigation, 'has-inline-heading': inlineHeading }"
    :title="title"
    :disabled="disabled"
    :content-centered="isContentCentered"
    class="tab-page"
  >
    <!-- Menu pages put their tabs on the title row to keep the table higher on screen. -->
    <template v-if="inlineHeading" #title>
      <span class="page-title-wrap tab-page-inline-title">{{ inlineTitle }}</span>
      <div :id="inlineTabsTargetId" class="tab-page-inline-tabs" />
    </template>
    <!-- Detail actions sit beside the heading only when there is no tab bar. -->
    <template v-else-if="$slots.heading" #title>
      <slot name="heading" />
    </template>
    <template v-if="!showTabNavigation && $slots.headingActions" #headingRightSide>
      <slot name="headingActions" />
    </template>
    <div :class="{ 'has-tab-navigation': showTabNavigation }" class="tab-page-wrapper">
      <!-- Object identity and status, shown above the tabs so every tab keeps the same context. -->
      <div v-if="$slots.summary" class="tab-page-summary">
        <slot name="summary" />
      </div>
      <div
        v-if="showTabNavigation || $slots.headingRightSide"
        v-show="!inlineHeading"
        class="tab-page-submenu"
      >
        <Teleport
          v-if="showTabNavigation"
          :to="`#${inlineTabsTargetId}`"
          :disabled="!inlineHeading"
          defer
        >
          <div v-if="showTabNavigation" ref="tabNav" class="page-submenu">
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
              v-model="iActiveMenu"
              class="tab-page-tabs"
              :class="{ 'has-overflow': hasOverflow, 'has-more': showTabMore }"
              :style="tabFadeStyle"
              :before-leave="beforeTabLeave"
              @tab-click="handleTabClick"
              @keydown.left.right.up.down.exact.prevent
              @scroll.capture.passive="onTabScroll"
              @wheel.capture.passive="cancelTabAnimation"
              @touchstart.passive="startTabTouch"
              @touchend.passive="endTabTouch"
              @touchcancel.passive="endTabTouch"
            >
              <template v-for="item in tabIndices" :key="item.name">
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
              @command="selectOverflowTab"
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
        </Teleport>

        <div v-if="$slots.headingRightSide || $slots.headingActions" class="tab-page-submenu-right">
          <slot name="headingRightSide">
            <slot name="headingActions" />
          </slot>
        </div>
      </div>

      <div
        class="tab-page-content"
        :data-active-tab="iActiveMenu"
        @reveal-tab="scheduleTabOverflow"
      >
        <el-alert
          v-if="iHelpMessage && helpAlertVisible"
          class="tab-page-alert"
          :closable="true"
          type="info"
          @close="helpAlertVisible = false"
        >
          <slot name="help-tip">
            <span v-sanitize="iHelpMessage" class="announcement-main" />
          </slot>
        </el-alert>
        <template v-if="!loading">
          <slot :showTabNavigation="showTabNavigation">
            <keep-alive v-if="computeActiveComponent">
              <component :is="computeActiveComponent" />
            </keep-alive>
          </slot>
        </template>
      </div>
    </div>
  </Page>
</template>

<script>
import Icon from '@/components/Widgets/Icon'
import { TAB_NAVIGATION_CONTEXT, TAB_NAVIGATION_SCOPE } from '@/components/Drawer/context'
import { toSentenceCase } from '@/utils/common/index'
import { isSubPageRoute, resolveAsyncComponentCompat } from '@/utils/vue'
import { scopedLocalStorage as localStorage } from '@/utils/storage'
import Page from '../Page/'
import { PAGE_HEADING_HIDDEN } from '../Page/headingVisibility'
import pageContentLayout from '../pageContentLayout'

const TAB_FADE_WIDTH = 28

export default {
  name: 'TabPage',
  mixins: [pageContentLayout],
  components: {
    Page,
    Icon
  },
  inject: {
    settingsLeaveGuard: { default: null },
    // Only the outermost TabPage owns the page heading.
    tabPageHeadingOwned: { default: false },
    // A route shell can show the heading instead (see Page).
    headingHiddenBy: { from: PAGE_HEADING_HIDDEN, default: null },
    tabNavigationContext: {
      from: TAB_NAVIGATION_CONTEXT,
      default: () => ({ scope: TAB_NAVIGATION_SCOPE.ROUTE })
    }
  },
  provide() {
    return {
      tabPageHeadingOwned: true,
      willChangePageTab: (query) => this.getPropActiveTab(query) !== this.activeTab,
      // Only the outer TabPage owns drawerTab; tabs nested inside its content
      // keep their own local state.
      [TAB_NAVIGATION_CONTEXT]:
        this.tabNavigationContext.scope === TAB_NAVIGATION_SCOPE.DRAWER
          ? { scope: TAB_NAVIGATION_SCOPE.LOCAL }
          : this.tabNavigationContext
    }
  },
  props: {
    disabled: Boolean,
    submenu: {
      type: Array,
      default: () => []
    },
    activeMenu: {
      type: String,
      required: true
    },
    helpMessage: {
      type: String,
      default: ''
    },
    // 兼容调用方用 :help-tip 传入提示。若不在此声明，help-tip 会经 $attrs 透传到内层 Page，
    // 被渲染成 .page-alert（位于 page-heading 与 page-submenu 之间），导致提示与其它页面不一致。
    // 这里显式接收，统一渲染到 tab-page-content 内的 tab-page-alert。
    helpTip: {
      type: String,
      default: ''
    },
    title: {
      type: String,
      default: ''
    },
    navigationScope: {
      type: String,
      default: 'auto',
      validator: (value) => ['auto', ...Object.values(TAB_NAVIGATION_SCOPE)].includes(value)
    },
    rememberActiveTab: {
      type: Boolean,
      default: false
    },
    showSingleTab: {
      type: Boolean,
      default: false
    },
    clearQueryKeysOnTabChange: {
      type: Array,
      default: () => []
    }
  },
  emits: ['update:activeMenu', 'tab-click'],
  data() {
    return {
      loading: false,
      helpAlertVisible: true,
      toSentenceCase: toSentenceCase,
      activeTab: this.activeMenu,
      // A history entry without ?tab must resolve independently of the mutable v-model.
      defaultTab: this.activeMenu,
      navigationActive: true,
      ownerPath: this.$route.path,
      // Cached pages keep reacting while a sub-page is open; layout must follow the owning route.
      ownerRouteName: this.$route.name,
      ownerView: this.$route.meta?.view,
      ownerRouteTitle: this.$route.meta?.title || '',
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
    isContentCentered() {
      const activeTab = this.tabIndices.find((item) => item.name === this.iActiveMenu)
      return activeTab?.contentCentered ?? this.pageContentCentered
    },
    iHelpMessage() {
      return this.helpMessage || this.helpTip
    },
    effectiveNavigationScope() {
      if (this.navigationScope !== 'auto') {
        return this.navigationScope
      }
      return this.tabNavigationContext.scope
    },
    shouldSyncTabState() {
      return this.effectiveNavigationScope === TAB_NAVIGATION_SCOPE.ROUTE
    },
    isDrawerNavigation() {
      return this.effectiveNavigationScope === TAB_NAVIGATION_SCOPE.DRAWER
    },
    activeTabStorageKey() {
      const routeKey =
        this.$route.name || this.$route.meta?.fullPath || this.$route.path || 'default'
      return `activeTab:${routeKey}`
    },
    iActiveMenu: {
      get() {
        return this.activeTab
      },
      set(item) {
        if (item === this.activeTab) return
        this.activeTab = item
        this.$emit('update:activeMenu', item)
        this.syncTabToRoute(item, { push: true })
      }
    },
    inlineHeading() {
      return (
        this.showTabNavigation &&
        !this.$slots.heading &&
        !this.$slots.headingRightSide &&
        !this.tabPageHeadingOwned &&
        !this.headingHiddenBy?.(this.$route) &&
        !this.$attrs.hideHeading &&
        !this.$attrs['hide-heading'] &&
        this.effectiveNavigationScope === TAB_NAVIGATION_SCOPE.ROUTE &&
        isSubPageRoute(this.ownerRouteName, this.ownerView) === false
      )
    },
    inlineTitle() {
      return toSentenceCase(this.title || this.ownerRouteTitle)
    },
    inlineTabsTargetId() {
      return `tab-page-inline-tabs-${this.$.uid}`
    },
    showTabNavigation() {
      if (this.disabled) return false
      return this.tabIndices.length > 1 || (this.showSingleTab && this.tabIndices.length === 1)
    },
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
    tabIndices() {
      const map = []
      this.submenu.forEach((v) => {
        const hidden = typeof v.hidden === 'function' ? v.hidden() : v.hidden
        if (!hidden) {
          map.push(v)
        }
      })
      return map
    },
    hiddenTabs() {
      return this.tabIndices.filter((item) => this.hiddenNames.includes(item.name))
    },
    computeActiveComponent() {
      let needActiveComponent = ''
      for (const i of this.submenu) {
        if (i.component && i.name === this.iActiveMenu) {
          needActiveComponent = this.resolveComponent(i.component)
          break
        }
      }
      return needActiveComponent
    }
  },
  watch: {
    activeMenu(newValue) {
      if (newValue === this.activeTab) return
      this.activeTab = newValue
      this.syncTabToRoute(newValue)
    },
    '$route.query.drawerTab'() {
      if (this.navigationActive && this.isDrawerNavigation) this.syncActiveTab()
    },
    '$route.query.tab'() {
      if (
        !this.shouldSyncTabState ||
        !this.navigationActive ||
        this.$route.path !== this.ownerPath
      ) {
        return
      }
      this.syncActiveTab()
    },
    activeTabStorageKey() {
      this.syncActiveTab()
    },
    iActiveMenu(newValue) {
      if (
        newValue &&
        this.rememberActiveTab &&
        this.shouldSyncTabState &&
        this.navigationActive &&
        this.$route.path === this.ownerPath
      ) {
        localStorage.setItem(this.activeTabStorageKey, newValue)
      }
      this.scheduleTabOverflow()
    },
    tabIndices() {
      this.scheduleTabOverflow()
    },
    showTabMore(visible) {
      // The dropdown is teleported and stays open even when its trigger is hidden.
      if (!visible) this.$refs.tabMore?.handleClose()
    },
    showTabNavigation(visible) {
      this.stopObservingTabOverflow()
      if (visible) this.observeTabOverflow()
    },
    iHelpMessage() {
      this.helpAlertVisible = true
    }
  },
  created() {
    if (this.shouldSyncTabState && this.rememberActiveTab) {
      this.defaultTab = localStorage.getItem(this.activeTabStorageKey) || this.activeMenu
    }
    this.syncActiveTab()
    this.loading = false
  },
  mounted() {
    this.observeTabOverflow()
  },
  activated() {
    this.navigationActive = true
    this.syncActiveTab()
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
    selectOverflowTab(name) {
      if (name === this.activeTab) {
        this.scheduleTabOverflow()
        return
      }
      this.$emit('tab-click', { name, paneName: name })
      const routed =
        this.shouldSyncTabState &&
        this.navigationActive &&
        this.$route.path === this.ownerPath &&
        this.$route.query.tab !== name
      // Switch route-synced tabs through the router so unsaved-change guards can cancel the
      // move; the ?tab watcher then selects the tab.
      if (routed) this.syncTabToRoute(name, { push: true })
      else this.iActiveMenu = name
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
    },
    beforeTabLeave(tab) {
      // When there are edits, only update the selected tab after the router
      // accepts the move. This also covers keyboard navigation.
      if (
        tab !== this.activeTab &&
        this.shouldSyncTabState &&
        this.settingsLeaveGuard?.hasChanges()
      ) {
        this.syncTabToRoute(tab, { push: true })
        return false
      }
      return true
    },
    syncTabToRoute(tab, { push = false } = {}) {
      if (!tab || !this.navigationActive || this.$route.path !== this.ownerPath) return
      if (this.isDrawerNavigation) {
        this.tabNavigationContext.setTab(tab)
        return
      }
      if (!this.shouldSyncTabState || this.$route.query.tab === tab) return
      const query = { ...this.$route.query }
      for (const key of this.clearQueryKeysOnTabChange) delete query[key]
      const location = {
        path: this.$route.path,
        query: { ...query, tab },
        hash: this.$route.hash
      }
      if (push) this.$router.push(location)
      else this.$router.replace(location)
    },
    handleTabClick(tab) {
      // Element Plus exposes the pane name as `paneName`. Keep `name` in the
      // forwarded event for existing consumers, but let el-tabs' v-model be
      // the single source of truth for the active tab. Reassigning from the
      // obsolete `tab.name` clears the active component on repeated clicks.
      const name = tab.paneName ?? tab.name ?? tab.props?.name
      this.$emit('tab-click', tab.name === name ? tab : { ...tab, name })
    },
    resolveComponent(component) {
      return resolveAsyncComponentCompat(component)
    },
    getPropActiveTab(query = this.$route.query) {
      let activeTab = ''

      const preActiveTabs = this.isDrawerNavigation
        ? [this.$route.query.drawerTab, this.activeMenu]
        : this.shouldSyncTabState
          ? [query.tab, this.defaultTab, this.activeMenu]
          : [this.$context.get('tab', { scope: 'overlay' }), this.activeMenu]

      for (const preTab of preActiveTabs) {
        const currentTab = typeof preTab === 'string' ? preTab : ''
        for (const tabName of this.tabIndices) {
          const currentTabName = tabName?.name || ''
          if (!tabName.disabled && currentTab.toLowerCase() === currentTabName.toLowerCase()) {
            return currentTabName
          }
        }
      }

      activeTab = this.tabIndices.find((tab) => !tab.disabled)?.name || ''
      return activeTab
    },
    syncActiveTab() {
      if (!this.navigationActive || this.$route.path !== this.ownerPath) return
      const activeTab = this.getPropActiveTab()
      if (!activeTab) {
        return
      }
      this.activeTab = activeTab
      if (this.isDrawerNavigation) this.syncTabToRoute(activeTab)
      if (this.activeMenu !== activeTab) {
        this.$emit('update:activeMenu', activeTab)
      }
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

.tab-page {
  --tab-page-header-height: 40px;

  // Match the plain page heading (50px + bottom border); `.has-tab-navigation` alone would shrink it.
  &.has-tab-navigation.has-inline-heading > :deep(.page-head .page-heading) {
    height: 50px;
    align-items: stretch;
    border-bottom: 1px solid var(--panel-border-color, var(--el-border-color));

    .el-row,
    .page-heading-left {
      height: 100%;
    }

    .page-heading-left {
      flex: 1 1 auto;
      max-width: 100%;
      align-items: stretch;
      gap: 0;
    }

    .page-heading-right {
      display: none;
    }
  }

  // Keep the title fixed while the tabs scroll beside it.
  :deep(.tab-page-inline-title) {
    display: flex;
    align-items: center;
    flex: none;
    font-weight: 600;
    white-space: nowrap;
  }

  :deep(.tab-page-inline-tabs) {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    align-items: flex-end;

    // The Teleport target can be empty before the tab labels mount.
    &:has(.el-tabs__item + .el-tabs__item)::before {
      content: '';
      flex: none;
      align-self: center;
      width: 1px;
      height: 15px;
      margin: 0 var(--tab-page-divider-gap, 18px);
      border-radius: 1px;
      background-color: var(--el-border-color);
    }
  }

  :deep(.tab-page-inline-tabs .page-submenu) {
    // Fill the heading so tab labels share the title's baseline and the active bar meets the border.
    --tab-page-header-height: 49px;
    --tab-page-inline-padding: 0px;
    flex: 1 1 auto;
    min-width: 0;

    // Account for the arrow's own padding without changing the overflow threshold.
    > .tab-page-arrow:first-child {
      margin-inline-start: -6px;
    }
  }

  &.has-tab-navigation > :deep(.page-head .page-heading) {
    height: 44px;
    border-bottom: 0;
  }

  .tab-page-summary {
    flex: none;
    min-width: 0;
    padding: 2px var(--page-inline-padding, 20px) 10px;
    background-color: var(--page-background-color, #fff);
  }

  @media (max-width: 1200px) {
    --tab-page-item-padding: 10px;
    --tab-page-divider-gap: 12px;
  }

  @media (max-width: 560px) {
    --tab-page-divider-gap: 8px;

    // Long translations must leave room for the tab strip and both arrows.
    :deep(.tab-page-inline-title) {
      display: block;
      align-self: center;
      max-width: 33%;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    :deep(.tab-page-inline-tabs) {
      --tab-page-item-padding: 8px;
    }
  }

  // An inline heading reads as a plain page heading, so use the plain page content inset too.
  &.has-inline-heading .tab-page-wrapper.has-tab-navigation > .tab-page-content {
    --page-scroll-padding-top: var(--page-content-top-padding, 12px);
  }

  .tab-page-wrapper {
    height: 100%;
    display: flex;
    flex-direction: column;
    min-height: 0;

    &.has-tab-navigation > .tab-page-content {
      --page-scroll-padding-top: 16px;

      // Keep part of the 16px inset visible as the white form scrolls under the tabs.
      &:has(:deep(.settings-form-panel:not(.settings-form-panel--plain))) {
        --page-scroll-padding-top: 10px;
        border-block-start: 6px solid var(--page-content-background-color, #f3f3f4);
      }
    }

    &.has-tab-navigation > .tab-page-submenu {
      position: relative;
      z-index: 1;
      flex-shrink: 0;
      border-bottom: 0;
      box-shadow: 0 2px 3px -2px rgb(0 0 0 / 8%);
    }
  }
}

:global(html.dark .tab-page .tab-page-wrapper.has-tab-navigation > .tab-page-submenu) {
  box-shadow: 0 1px 0 var(--panel-border-color, var(--el-border-color));
}

.tab-page {
  .tab-page-submenu {
    display: flex;
    align-items: stretch;
    min-height: var(--tab-page-header-height, 34px);
    box-sizing: border-box;
    background-color: var(--page-background-color, #fff);
    border-bottom: 0;
    overflow: visible;
  }

  // Reserve the action column; tabs that do not fit beside it scroll.
  .tab-page-wrapper.has-tab-navigation > .tab-page-submenu:has(> .tab-page-submenu-right) {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;

    > .page-submenu {
      overflow: hidden;
    }
  }

  .tab-page-submenu .page-submenu {
    flex: 1 1 auto;
    min-width: 0;
  }

  .tab-page-submenu-right {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    margin-left: 12px;
    padding-right: var(--page-inline-padding, 20px);
    flex-shrink: 0;
  }

  .tab-page-submenu-right:only-child {
    margin-left: auto;
  }

  .tab-page-submenu-right :deep(.el-button) {
    padding: 5px 8px;
  }

  > :deep(.page-content) {
    overflow-y: hidden;
    padding: var(--page-content-top-padding, 12px) 0 0;
    scrollbar-gutter: auto;
    background-color: var(--page-content-background-color, #f3f3f4);
  }

  &.has-tab-navigation > :deep(.page-content) {
    padding-top: 0;
    background-color: var(--page-content-background-color, #f3f3f4);
  }

  .tab-page-content {
    --page-scroll-padding-top: 10px;
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    gap: var(--page-section-gap, 8px);
    min-height: 0;
    min-width: 0;
    padding: var(--page-scroll-padding-top) var(--page-inline-padding, 20px) 0;
    overflow: auto;
    scrollbar-gutter: auto;
    background-color: var(--page-content-background-color, #f3f3f4);

    // A vertical scrollbar must not move the sidebar folding threshold.
    &:has(:deep(.settings-form-grid--cards)) {
      scrollbar-gutter: stable;
    }

    // 子页跟随可用宽度收缩；表格等需要最小列宽的组件自己承担横向滚动。
    > :deep(*) {
      flex-shrink: 0;
      min-width: 0;
      max-width: 100%;
      box-sizing: border-box;
    }

    /*
     * flex 列 + overflow-y:auto 的容器会裁掉自身 padding-bottom（Chrome 已知行为），
     * 导致滚到底时最后一块内容贴边。用一个不参与裁剪的 ::after 占位块补回底部间距。
     */
    &::after {
      content: '';
      display: block;
      flex: 0 0 22px;
      height: 22px;
    }
  }

  /*
   * <keep-alive> 要求单一根节点，内容组件因此普遍用一个
   * <div>（无 class 或 class=""）包裹多个区块（如 el-alert + IBox）。该 wrapper 会成为唯一的
   * flex 子节点，使外层 gap 对其内部区块失效。这里让纯结构 wrapper 自身成为 flex 列并复用同样的
   * gap，恢复区块间距。
   * 带 class 的 wrapper（如 .auth-container）class 以自身类名开头，均不命中，保持不变。
   */
  .tab-page-content > :deep(div:not([class])),
  .tab-page-content > :deep(div[class='']) {
    display: flex;
    flex-direction: column;
    gap: var(--page-section-gap, 8px);
  }
}

.page-submenu :deep(.el-tabs__nav-wrap) {
  position: static;
}

.tab-page.page--content-centered:not(.drawer, .page .page)
  > :deep(.page-content > .tab-page-wrapper > .tab-page-content) {
  padding-inline: max(
    var(--page-inline-padding, 20px),
    calc((100% - var(--page-content-max-width)) / 2)
  );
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
