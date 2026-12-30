<template>
  <Page
    v-bind="$attrs"
    :class="{
      'has-tab-navigation': showTabNavigation,
      'has-page-tabs': hasPageTabs
    }"
    :title="hasPageTabs ? activeTabItem?.title || title : title"
    :help-message="iHelpMessage"
    :help-tab="hasTabHelp ? iActiveMenu : ''"
    :hide-heading-help="hasTabHelp && showTabNavigation"
    custom-help
    :disabled="disabled"
    :content-centered="isContentCentered"
    class="tab-page"
  >
    <template v-if="$slots.heading" #title>
      <slot name="heading" />
    </template>
    <template v-if="!showTabNavigation && $slots.headingActions" #headingRightSide>
      <slot name="headingActions" />
    </template>
    <template #default="{ helpAlert, helpAction, helpButtonAttrs, toggleHelp } = {}">
      <div :class="{ 'has-tab-navigation': showTabNavigation }" class="tab-page-wrapper">
        <!-- Object identity and status, shown above the tabs so every tab keeps the same context. -->
        <div v-if="$slots.summary" class="tab-page-summary">
          <slot name="summary" />
        </div>
        <div v-if="showTabNavigation || $slots.headingRightSide" class="tab-page-submenu">
          <TabBar
            v-if="showTabNavigation"
            v-model:active="iActiveMenu"
            :items="displayTabs"
            :page-arrows="shouldSyncTabState && !tabPageHeadingOwned"
            :select-tab="selectTab"
            :before-tab-leave="beforeTabLeave"
            :help-action="helpAction"
            :help-button-attrs="helpButtonAttrs"
            :toggle-help="toggleHelp"
            @tab-click="handleTabClick"
          >
            <template #badge="props"><slot name="badge" v-bind="props" /></template>
          </TabBar>
          <div
            v-if="$slots.headingRightSide || $slots.headingActions"
            class="tab-page-submenu-right"
          >
            <slot name="headingRightSide">
              <slot name="headingActions" />
            </slot>
          </div>
        </div>

        <div class="tab-page-content" :data-active-tab="iActiveMenu">
          <!-- A new tab restores its saved state without replaying the toggle animation. -->
          <Transition v-if="iHelpMessage" :key="iActiveMenu" name="page-help">
            <div v-if="helpAlert" class="page-help-banner">
              <el-alert v-bind="helpAlert" class="tab-page-alert">
                <slot name="help-tip" :tab="activeTabItem">
                  <span v-sanitize="iHelpMessage" class="announcement-main" />
                </slot>
              </el-alert>
            </div>
          </Transition>
          <template v-if="!loading">
            <slot :showTabNavigation="showTabNavigation">
              <keep-alive v-if="computeActiveComponent">
                <component :is="computeActiveComponent" />
              </keep-alive>
            </slot>
          </template>
        </div>
      </div>
    </template>
  </Page>
</template>

<script setup>
import TabBar from './TabBar.vue'
</script>

<script>
import { adjacentTab } from './tabShortcut'
import { tabPlacement } from './tabPlacement'
import { TAB_NAVIGATION_CONTEXT, TAB_NAVIGATION_SCOPE } from '@/components/Drawer/context'
import { toSentenceCase } from '@/utils/common/index'
import { isSubPageRoute, resolveAsyncComponentCompat } from '@/utils/vue'
import { scopedLocalStorage as localStorage } from '@/utils/storage'
import Page from '../Page/'
import pageContentLayout from '../pageContentLayout'

export default {
  name: 'TabPage',
  mixins: [pageContentLayout],
  components: {
    Page
  },
  inject: {
    settingsLeaveGuard: { default: null },
    sidebarTabs: { default: null },
    // Only the outermost TabPage owns the page heading.
    tabPageHeadingOwned: { default: false },
    tabNavigationContext: {
      from: TAB_NAVIGATION_CONTEXT,
      default: () => ({ scope: TAB_NAVIGATION_SCOPE.ROUTE })
    }
  },
  provide() {
    return {
      tabPageHeadingOwned: true,
      getListPageTab: () => this.activeTab,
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
      activeTab: this.activeMenu,
      // A history entry without ?tab must resolve independently of the mutable v-model.
      defaultTab: this.activeMenu,
      navigationActive: true,
      ownerPath: this.$route.path,
      // Cached pages keep reacting while a sub-page is open; layout must follow the owning route.
      ownerRouteName: this.$route.name,
      ownerRouteMeta: this.$route.meta || {}
    }
  },
  computed: {
    activeTabItem() {
      return this.tabIndices.find((item) => item.name === this.iActiveMenu)
    },
    isContentCentered() {
      return this.activeTabItem?.contentCentered ?? this.pageContentCentered
    },
    hasTabHelp() {
      if (!this.showTabNavigation && !this.hasPageTabs) return false
      const enabled = this.tabIndices.filter((item) => !item.disabled)
      return enabled.some((item) => item.helpTip !== enabled[0].helpTip)
    },
    iHelpMessage() {
      return this.activeTabItem?.helpTip || this.helpMessage || this.helpTip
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
    ownsPageTabs() {
      return !!(
        this.sidebarTabs &&
        this.shouldSyncTabState &&
        !this.tabPageHeadingOwned &&
        !this.$slots.heading &&
        !this.$slots.headingRightSide &&
        !this.$attrs.hideHeading &&
        !this.$attrs['hide-heading'] &&
        (this.ownerRouteMeta.sidebarTabIcon ||
          isSubPageRoute(this.ownerRouteName, this.ownerRouteMeta.view) === false)
      )
    },
    hasPageTabs() {
      return this.ownsPageTabs && !this.disabled && this.tabIndices.length > 1
    },
    listenForPageArrows() {
      return (
        this.navigationActive &&
        this.hasPageTabs &&
        tabPlacement(this.$store.getters.navigationLayout, this.ownerRouteMeta) !== 'top'
      )
    },
    pageTabState() {
      if (!this.ownsPageTabs || !this.navigationActive || this.$route.path !== this.ownerPath) {
        return null
      }
      // Keep only presentation data here, never cached components or their closures.
      const tabs = this.disabled
        ? []
        : this.displayTabs.map(({ name, title, icon, logo, disabled, hasHelp }) => ({
            name,
            title,
            icon,
            logo,
            disabled,
            hasHelp
          }))
      return {
        tabs,
        active: this.iActiveMenu,
        clearQueryKeys: this.clearQueryKeysOnTabChange,
        rememberTab: !!this.$route.query.tab && this.hasPageTabs
      }
    },
    showTabNavigation() {
      if (this.disabled || this.hasPageTabs) return false
      return this.tabIndices.length > 1 || (this.showSingleTab && this.tabIndices.length === 1)
    },
    tabIndices() {
      const map = []
      this.submenu.forEach((v) => {
        const hidden = typeof v.hidden === 'function' ? v.hidden() : v.hidden
        if (!hidden) {
          // Compare the actual text shown for each tab, including the page fallback.
          const tip = typeof v.helpTip === 'function' ? v.helpTip() : v.helpTip
          map.push({ ...v, helpTip: tip || this.helpMessage || this.helpTip || '' })
        }
      })
      return map
    },
    displayTabs() {
      const meta = this.ownerRouteMeta
      const menuLabel =
        this.shouldSyncTabState && meta.view === 'settings' && meta.icon
          ? toSentenceCase(meta.menuTitle || meta.title)
          : ''
      return this.tabIndices.map((item, index) => {
        const label = toSentenceCase(item.title)
        const useMenuIcon = index === 0 && menuLabel && label === menuLabel
        return {
          ...item,
          label,
          icon: useMenuIcon ? meta.icon : item.icon,
          logo: useMenuIcon ? undefined : item.logo,
          hasHelp: this.hasTabHelp && !item.disabled && !!item.helpTip
        }
      })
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
    listenForPageArrows: {
      immediate: true,
      handler(listen, previous, onCleanup) {
        if (!listen || typeof document === 'undefined') return
        document.addEventListener('keydown', this.handlePageArrow, true)
        onCleanup(() => document.removeEventListener('keydown', this.handlePageArrow, true))
      }
    },
    pageTabState: {
      immediate: true,
      handler(state) {
        if (state) this.sidebarTabs.set(this.ownerPath, state)
      }
    },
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
    }
  },
  created() {
    if (this.shouldSyncTabState && this.rememberActiveTab) {
      this.defaultTab = localStorage.getItem(this.activeTabStorageKey) || this.activeMenu
    }
    this.syncActiveTab()
    this.loading = false
  },
  activated() {
    this.navigationActive = true
    this.syncActiveTab()
  },
  deactivated() {
    this.navigationActive = false
  },
  beforeUnmount() {
    this.navigationActive = false
  },
  methods: {
    handlePageArrow(event) {
      const { key, target } = event
      if (key !== 'ArrowLeft' && key !== 'ArrowRight') return
      if (target !== document.body && target !== document.documentElement) return
      if (this.$route.path !== this.ownerPath) return
      const next = adjacentTab(event, this.$el, this.tabIndices, this.activeTab)
      if (next) return this.selectTab(next.name)
    },
    selectTab(name) {
      if (name === this.activeTab) return
      this.$emit('tab-click', { name, paneName: name })
      const routed =
        this.shouldSyncTabState &&
        this.navigationActive &&
        this.$route.path === this.ownerPath &&
        this.$route.query.tab !== name
      // Switch route-synced tabs through the router so unsaved-change guards can cancel the
      // move; the ?tab watcher then selects the tab.
      if (routed) return this.syncTabToRoute(name, { push: true })
      this.iActiveMenu = name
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
      if (push) return this.$router.push(location)
      return this.$router.replace(location)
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
.tab-page {
  --tab-page-header-height: 40px;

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

  .tab-page-wrapper {
    height: 100%;
    display: flex;
    flex-direction: column;
    min-height: 0;

    &.has-tab-navigation > .tab-page-content {
      --page-inset-without-help: 16px;

      &:not(:has(> .page-help-banner)) {
        --page-scroll-padding-top: var(--page-inset-without-help);

        // Keep part of the 16px inset visible as the white form scrolls under the tabs.
        &:has(:deep(.settings-form-panel:not(.settings-form-panel--plain))) {
          --page-scroll-padding-top: 10px;
          border-block-start: 6px solid var(--page-content-background-color, #f3f3f4);
        }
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

  &.has-page-tabs {
    > :deep(.page-content) {
      padding-top: 0;
    }

    .tab-page-wrapper > .tab-page-content {
      --page-inset-without-help: var(--page-content-top-padding, 12px);

      &:not(:has(> .page-help-banner)) {
        --page-scroll-padding-top: var(--page-inset-without-help);
      }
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

  // Reserve the action column before measuring the space available to tabs.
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

  &.has-tab-navigation > :deep(.page-content),
  > :deep(.page-content:has(> .tab-page-wrapper > .tab-page-content > .page-help-banner)) {
    padding-top: 0;
  }

  .tab-page-content {
    --page-scroll-padding-top: 10px;
    /* A single tab also has the outer page's top padding when its banner is hidden. */
    --page-inset-without-help: calc(var(--page-content-top-padding, 12px) + 10px);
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

    &:has(> .page-help-banner) {
      --page-scroll-padding-top: var(--page-section-gap, 8px);
    }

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

.tab-page.page--content-centered:not(.drawer, .page .page)
  > :deep(.page-content > .tab-page-wrapper > .tab-page-content) {
  padding-inline: max(
    var(--page-inline-padding, 20px),
    calc((100% - var(--page-content-max-width)) / 2)
  );
}
</style>
