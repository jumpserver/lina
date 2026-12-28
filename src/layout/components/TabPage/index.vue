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
          <TabView
            ref="tabView"
            v-model="iActiveMenu"
            :tabs="tabIndices"
            :before-leave="beforeTabLeave"
            @tab-click="handleTabClick"
            @overflow-select="selectOverflowTab"
          >
            <template #badge="{ tab }">
              <slot :tab="tab" name="badge" />
            </template>
          </TabView>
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
import TabView from './TabView.vue'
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
    Page,
    TabView
  },
  inject: {
    settingsLeaveGuard: { default: null },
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
      activeTab: this.activeMenu,
      // A history entry without ?tab must resolve independently of the mutable v-model.
      defaultTab: this.activeMenu,
      navigationActive: true,
      ownerPath: this.$route.path,
      // Cached pages keep reacting while a sub-page is open; layout must follow the owning route.
      ownerRouteName: this.$route.name,
      ownerView: this.$route.meta?.view,
      ownerRouteTitle: this.$route.meta?.title || ''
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
    scheduleTabOverflow() {
      this.$refs.tabView?.scheduleTabOverflow()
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
@use './inlineHeading';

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

  @include inlineHeading.layout;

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

.tab-page.page--content-centered:not(.drawer, .page .page)
  > :deep(.page-content > .tab-page-wrapper > .tab-page-content) {
  padding-inline: max(
    var(--page-inline-padding, 20px),
    calc((100% - var(--page-content-max-width)) / 2)
  );
}
</style>
