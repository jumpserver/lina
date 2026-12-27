<template>
  <Page
    v-bind="$attrs"
    :class="{ 'has-tab-navigation': showTabNavigation, 'has-inline-heading': inlineHeading }"
    :title="title"
    :show-disabled-back="inlineHeading"
    :help-message="iHelpMessage"
    :help-tab="hasTabHelp ? iActiveMenu : ''"
    custom-help
    :disabled="disabled"
    :content-centered="isContentCentered"
    class="tab-page"
  >
    <!-- Let the tabs use the title row and retain the page name for screen readers. -->
    <template v-if="inlineHeading" #title>
      <nav
        :id="inlineTabsTargetId"
        :key="tabNavVersion"
        class="tab-page-inline-tabs"
        :aria-label="inlineTitle"
      />
    </template>
    <!-- Detail actions sit beside the heading only when there is no tab bar. -->
    <template v-else-if="$slots.heading" #title>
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
        <div
          v-if="showTabNavigation || $slots.headingRightSide"
          v-show="!inlineHeading"
          class="tab-page-submenu"
        >
          <Teleport
            v-if="showTabNavigation"
            :key="tabNavVersion"
            :to="`#${inlineTabsTargetId}`"
            :disabled="!inlineHeading"
            defer
          >
            <div
              v-if="showTabNavigation"
              ref="tabNav"
              class="page-submenu"
              @keydown.capture="handleTabArrow"
            >
              <el-tabs
                ref="tabs"
                v-model="iActiveMenu"
                class="tab-page-tabs"
                :class="{
                  'has-menu-selection': moreActive,
                  'is-single': visibleTabCount === 1 || tabIndices.length === 1
                }"
                :before-leave="beforeTabLeave"
                @tab-click="handleTabClick"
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
                        <img
                          v-if="item.logo"
                          :src="item.logo"
                          class="pre-icon"
                          alt=""
                          draggable="false"
                        />
                        <Icon v-else-if="item.icon" :icon="item.icon" class="pre-icon" />
                        <span class="tab-page-label" :data-label="item.label">{{
                          item.label
                        }}</span>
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
                  :aria-label="moreActive ? `${$t('More')} ${activeTabItem.title}` : undefined"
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
                        <img
                          v-if="item.logo"
                          :src="item.logo"
                          class="pre-icon"
                          alt=""
                          draggable="false"
                        />
                        <Icon v-else-if="item.icon" :icon="item.icon" class="pre-icon" />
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
          </Teleport>

          <div
            v-if="$slots.headingRightSide || $slots.headingActions"
            class="tab-page-submenu-right"
          >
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

<script>
import { focusFromShortcut } from '@/components/Settings/inputModality'
import { canUseSearchShortcut, isVisible } from '@/components/Settings/searchShortcut'
import { rowActionMenuProps } from '@/components/Table/actionMenu'
import Icon from '@/components/Widgets/Icon'
import { TAB_NAVIGATION_CONTEXT, TAB_NAVIGATION_SCOPE } from '@/components/Drawer/context'
import { toSentenceCase } from '@/utils/common/index'
import { isSubPageRoute, resolveAsyncComponentCompat } from '@/utils/vue'
import { scopedLocalStorage as localStorage } from '@/utils/storage'
import Page from '../Page/'
import pageContentLayout from '../pageContentLayout'
import { tabIcon } from './tabIcons'

export default {
  name: 'TabPage',
  mixins: [pageContentLayout],
  components: {
    Page,
    Icon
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
      ownerRouteMeta: this.$route.meta || {},
      visibleTabCount: null,
      tabNavVersion: 0,
      recoveringTabNav: false,
      tabRowWidth: 0,
      tabOverflowObserver: null,
      tabOverflowFrame: null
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
      if (!this.showTabNavigation) return false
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
    inlineHeading() {
      return (
        this.showTabNavigation &&
        this.tabIndices.length > 1 &&
        !this.$slots.heading &&
        !this.$slots.headingRightSide &&
        !this.tabPageHeadingOwned &&
        !this.$attrs.hideHeading &&
        !this.$attrs['hide-heading'] &&
        this.effectiveNavigationScope === TAB_NAVIGATION_SCOPE.ROUTE &&
        isSubPageRoute(this.ownerRouteName, this.ownerRouteMeta.view) === false
      )
    },
    inlineTitle() {
      return toSentenceCase(this.title || this.ownerRouteMeta.title || '')
    },
    inlineTabsTargetId() {
      return `tab-page-inline-tabs-${this.$.uid}`
    },
    showTabNavigation() {
      if (this.disabled) return false
      return this.tabIndices.length > 1 || (this.showSingleTab && this.tabIndices.length === 1)
    },
    moreMenuProps() {
      return rowActionMenuProps
    },
    hasOverflow() {
      return this.visibleTabCount !== null && this.visibleTabCount < this.tabIndices.length
    },
    moreActive() {
      return (
        this.hasOverflow &&
        this.visibleTabCount > 0 &&
        this.hiddenTabs.some((item) => item.name === this.iActiveMenu)
      )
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
          icon: useMenuIcon ? meta.icon : item.icon || tabIcon(item.name),
          logo: useMenuIcon ? undefined : item.logo,
          active: item.name === this.iActiveMenu,
          hasHelp: this.hasTabHelp && !item.disabled && !!item.helpTip,
          overflow: this.hasOverflow && index >= this.visibleTabCount
        }
      })
    },
    hiddenTabs() {
      return this.displayTabs.filter((item) => item.overflow)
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
    hasOverflow(visible) {
      if (!visible) this.onMoreVisibility(false)
    },
    showTabNavigation(visible) {
      this.stopObservingTabOverflow()
      if (visible) this.observeTabOverflow()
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
    this.recoveringTabNav = false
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
    recoverTabNavigation() {
      // Retry once per missing bar. Keep the active page, filters and requests intact.
      if (this.recoveringTabNav || !this.$el?.isConnected || !this.inlineHeading) return
      this.recoveringTabNav = true
      this.stopObservingTabOverflow()
      this.tabNavVersion++
      this.observeTabOverflow()
    },
    async observeTabOverflow() {
      // Deferred Teleport mounts the menu tabs after the parent's mounted hook.
      await this.$nextTick()
      if (!this.navigationActive || this.tabOverflowObserver) return
      const nav = this.$refs.tabNav
      if (!nav) return this.recoverTabNavigation()
      if (this.shouldSyncTabState && !this.tabPageHeadingOwned) {
        document.addEventListener('keydown', this.handlePageArrow)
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
      if (!this.navigationActive || !this.showTabNavigation) return
      if (!tabNav?.isConnected || !list?.isConnected) return this.recoverTabNavigation()
      const items = [...list.querySelectorAll('[role="tab"]')]
      if (!items.length) return this.recoverTabNavigation()
      this.recoveringTabNav = false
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
      // A menu click can leave focus on the current link or on the document.
      if (
        target === document.body ||
        target === document.documentElement ||
        target.closest?.('.left-menu a.router-link-exact-active')
      ) {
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
      const { key, target, altKey, ctrlKey, metaKey, shiftKey } = event
      const nav = this.$refs.tabNav
      if (altKey || ctrlKey || metaKey || shiftKey || !this.navigationActive || !isVisible(nav)) {
        return
      }
      if (
        !canUseSearchShortcut(event, {
          owner: nav,
          popover: '.el-dropdown__popper, .el-select__popper, .node-search-popper'
        })
      ) {
        return
      }
      const tabs = this.displayTabs.filter((tab) => !tab.disabled)
      if (tabs.length < 2) return
      const direction = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1
      let index = tabs.findIndex((tab) => tab.active)
      if (target.matches?.('.tab-page-more__trigger') && !this.moreActive) {
        const firstHidden = tabs.findIndex((tab) => tab.overflow)
        if (firstHidden < 0) return
        index = direction < 0 ? firstHidden : firstHidden - 1
      }
      event.preventDefault()
      const next = tabs[(index + direction + tabs.length) % tabs.length]
      await this.selectTab(next.name)
      await this.$nextTick()
      // A route guard may cancel navigation or move focus to another control.
      if (!this.navigationActive || this.activeTab !== next.name || this.$refs.tabNav !== nav) {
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
    stopObservingTabOverflow() {
      if (typeof document !== 'undefined') {
        document.removeEventListener('keydown', this.handlePageArrow)
      }
      this.onMoreVisibility(false)
      this.$refs.tabMore?.handleClose()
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
      // Remember the accepted route, never a pending selection or a drawer tab.
      if (
        this.sidebarTabs &&
        this.shouldSyncTabState &&
        !this.tabPageHeadingOwned &&
        isSubPageRoute(this.ownerRouteName, this.ownerRouteMeta.view) === false
      ) {
        this.sidebarTabs.set(
          this.ownerPath,
          this.showTabNavigation && this.$route.query.tab ? activeTab : null
        )
      }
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
.page-submenu,
.tab-page-more__item {
  --tab-indicator-size: 2px;
  --tab-leading-icon-size: 15px;
  --tab-active-label-color: #000;
  --tab-active-label-weight: 500;

  html.dark & {
    --tab-active-label-color: #fff;
  }
}

// Keep inactive labels a little darker than their leading icons.
html:not(.dark) .page-submenu :deep(.el-tabs__item:not(.is-active, .is-disabled)),
html:not(.dark) .tab-page-more__trigger:not(.is-active),
html:not(.dark) .el-dropdown-menu__item:not(.is-disabled) > .tab-page-more__item:not(.is-active) {
  --tab-regular-weight: 40%;

  .tab-page-label {
    color: color-mix(in srgb, var(--el-text-color-primary) 75%, var(--el-text-color-regular));
  }
}

.page-submenu :deep(.el-tabs__item),
.tab-page-more__trigger,
.tab-page-more__item {
  --tab-page-item-color: color-mix(
    in srgb,
    var(--el-text-color-regular) var(--tab-regular-weight, 55%),
    var(--el-text-color-primary, #303133)
  );

  @supports not (color: color-mix(in srgb, black, white)) {
    --tab-page-item-color: var(--el-text-color-regular);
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
    }
  }

  &.is-active,
  &:active,
  &[aria-expanded='true'] {
    background-color: var(--page-heading-hover-bg);
  }

  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: -2px;
  }
}

// Measure both font weights so selecting a tab never moves its neighbors.
.tab-page-label[data-label]::after {
  content: attr(data-label);
  display: block;
  height: 0;
  font-weight: var(--tab-active-label-weight);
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
  color: var(--tab-active-label-color);
}

.tab-page-more__item.is-active,
.page-submenu :deep(.el-tabs__item.is-active) {
  .tab-page-label {
    color: var(--tab-active-label-color);
    font-weight: var(--tab-active-label-weight);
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
  font-size: 14px;
  font-weight: 400;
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
    outline: 2px solid var(--el-color-primary);
    outline-offset: -3px;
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
    font-size: var(--tab-leading-icon-size);
    line-height: 1;
    vertical-align: middle;

    &:not(img) {
      opacity: 0.75;
    }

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

// Brand artwork uses the same box as the other tab icons.
img.pre-icon {
  object-fit: contain;

  html.dark & {
    filter: brightness(1.16);
  }
}

// Add to the 6px flex gap only before the label, leaving badges and help unchanged.
.pre-icon + .tab-page-label {
  margin-inline-start: 2px;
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

.tab-page {
  --tab-page-header-height: 40px;
  --tab-page-divider-gap: 18px;
  --tab-label-inset: 10px;

  &.has-tab-navigation.has-inline-heading > :deep(.page-head .page-heading) {
    height: var(--page-heading-height);
    align-items: stretch;
    border-bottom: 1px solid var(--panel-border-color, var(--el-border-color));

    .el-row,
    .page-heading-left {
      height: 100%;
    }

    .dashboard-icon {
      margin-inline-end: 0;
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

  :deep(.tab-page-inline-tabs) {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    align-items: flex-end;
  }

  :deep(.tab-page-inline-tabs .page-submenu) {
    // Leave the 1px heading border below the active bar and center More on whole pixels.
    --tab-page-header-height: calc(var(--page-heading-height) - 1px);
    --tab-more-offset: 1px;
    --tab-page-inline-padding: 0px;
    flex: 1 1 auto;
    min-width: 0;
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
    --tab-page-divider-gap: 12px;
  }

  @media (max-width: 560px) {
    --tab-page-divider-gap: 7px;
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

  // Without a banner, inline tabs use the same top inset as a plain page heading.
  &.has-inline-heading .tab-page-wrapper > .tab-page-content {
    --page-inset-without-help: var(--page-content-top-padding, 12px);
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
    font-size: var(--tab-leading-icon-size);

    &:not(img) {
      opacity: 0.75;
    }

    i {
      margin-right: 0;
    }
  }
}
</style>
