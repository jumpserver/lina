<template>
  <div v-if="lunaSurface" class="app-wrapper"><AppMain /></div>
  <div v-else :class="classObj" class="app-wrapper" @keydown.esc="closeMobileMenu">
    <div
      v-if="device === 'mobile' && sidebar.opened"
      class="drawer-bg"
      @click="handleClickOutside"
    />
    <div :class="{ 'fixed-header': fixedHeader }" class="disabled-when-print">
      <NavHeader
        :organization-enabled="showOrganization"
        :show-organization="headerOrganization"
        @organization-placement="organizationPlacement = $event"
      />
    </div>
    <div :class="{ hasTagsView: needTagsView }" class="main-container">
      <NavLeft
        :show-organization="showOrganization && organizationPlacement === 'sidebar'"
        :inert="device === 'mobile' && !sidebar.opened"
        class="sidebar-container disabled-when-print"
      />
      <app-main :inert="device === 'mobile' && (sidebar.opened || !!loadingMenu)" />
      <div
        v-if="device === 'mobile' && loadingMenu"
        class="menu-route-loading"
        role="status"
        :inert="sidebar.opened"
      >
        <el-icon class="is-loading" aria-hidden="true"><Loading /></el-icon>
        <span>{{ loadingMenu }}</span>
        <span>{{ $t('Loading') }}…</span>
      </div>
    </div>
  </div>
</template>

<script>
import { isLunaSurface } from '@/utils/lunaWorkbench'
import { computed, reactive } from 'vue'
import { menuLocation, sidebarMenu } from './components/NavLeft/menuTree'
import AppMain from './components/AppMain.vue'
import NavHeader from './components/NavHeader/index.vue'
import NavLeft from './components/NavLeft/index.vue'
import { useResizeHandler } from '@/utils/vue/useResizeHandler'

export default {
  name: 'Layout',
  routeViewShell: true,
  components: {
    NavLeft,
    NavHeader,
    AppMain
  },
  provide() {
    // Active pages publish their resolved tabs per user and organization.
    const tabs = reactive(new Map())
    const key = (path) => {
      const { currentUser, currentOrg, preOrg } = this.$store.getters
      const org = currentOrg?.autoEnter ? preOrg || currentOrg : currentOrg
      return `${currentUser?.id}:${org?.id}:${path.replace(/\/+$/, '')}`
    }
    const get = (path) => tabs.get(key(path))
    const menu = computed(() => sidebarMenu(this, get))
    return {
      sidebarTabs: {
        get,
        getMenu: () => menu.value,
        location: (item) => menuLocation(item, this.$route, get),
        onNavigate: this.onMenuNavigate,
        set(path, state) {
          if (state) tabs.set(key(path), state)
          else tabs.delete(key(path))
        }
      }
    }
  },
  setup() {
    useResizeHandler()
  },
  data() {
    return { organizationPlacement: null, loadingMenu: '' }
  },
  computed: {
    lunaSurface() {
      return isLunaSurface(this.$route.path)
    },
    showOrganization() {
      return this.$route.meta?.showOrganization !== false && this.$hasLicense()
    },
    headerOrganization() {
      return this.showOrganization && ['header', 'compact'].includes(this.organizationPlacement)
    },
    sidebar() {
      return this.$store.state.app.sidebar
    },
    device() {
      return this.$store.state.app.device
    },
    fixedHeader() {
      return true
      // return this.$store.state.settings.fixedHeader
    },
    needTagsView() {
      return false
      // return this.$store.state.settings.tagsView
    },
    classObj() {
      const mobile = this.device === 'mobile'
      // Only the mobile overlay needs to change the entire app shell on toggle.
      return {
        'has-header-organization': this.headerOrganization && !mobile,
        'compact-organization': this.organizationPlacement === 'compact' && !mobile,
        hideSidebar: mobile && !this.sidebar.opened,
        openSidebar: mobile && this.sidebar.opened,
        withoutAnimation: mobile && this.sidebar.withoutAnimation,
        mobile
      }
    }
  },
  watch: {
    $route: 'clearMenuLoading',
    'sidebar.opened'(opened) {
      if (this.device !== 'mobile' || !opened) return
      this.$nextTick(() => this.$el.querySelector('.switch-view')?.focus({ preventScroll: true }))
    }
  },
  beforeUnmount() {
    this.clearMenuLoading()
  },
  methods: {
    async onMenuNavigate(item, navigation) {
      this.clearMenuLoading()
      if (this.device !== 'mobile') return
      this.handleClickOutside()
      // Keep the current component mounted while lazy imports and leave guards run.
      const timer = setTimeout(() => {
        this.loadingMenu = [item.parentTitle, item.title].filter(Boolean).join(' / ')
      }, 150)
      this.menuLoadingTimer = timer
      try {
        await navigation
      } finally {
        // A previous download can settle after a different menu item was chosen.
        if (this.menuLoadingTimer === timer) this.clearMenuLoading()
      }
    },
    clearMenuLoading() {
      clearTimeout(this.menuLoadingTimer)
      this.menuLoadingTimer = null
      this.loadingMenu = ''
    },
    closeMobileMenu(event) {
      if (event.defaultPrevented || this.device !== 'mobile' || !this.sidebar.opened) return
      this.handleClickOutside()
      this.$el.querySelector('.hamburger-container')?.focus()
    },
    handleClickOutside() {
      this.$store.dispatch('app/closeSideBar', { withoutAnimation: false })
    }
  }
}
</script>

<style lang="scss" scoped>
@use '@/styles/mixin' as *;
@use '@/styles/variables' as *;

.app-wrapper {
  @include clearfix;
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100vh;
  height: 100dvh;
  min-height: 0;
  width: 100%;
  overflow: hidden;
  box-sizing: border-box;

  // 页面内各分区共用同一套间距，窄屏只在布局根上收紧一次。
  --nav-control-height: 28px;
  --page-inline-padding: 20px;
  --page-content-top-padding: 12px;
  --page-content-bottom-padding: 22px;
  --page-section-gap: 8px;
  --sidebar-footer-height: 44px;

  &.has-header-organization {
    --page-title-inset: var(--page-heading-icon-inset);

    &.compact-organization {
      --page-title-inset: calc((var(--nav-control-height) - var(--page-title-icon-size)) / 2);
    }
  }

  &.mobile.openSidebar {
    position: fixed;
    inset: 0;
  }
}
.menu-route-loading {
  position: absolute;
  inset: 0;
  z-index: 999;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: var(--page-inline-padding);
  background: var(--page-background-color);
  color: var(--el-text-color-regular);
  font-size: 13px;

  .el-icon {
    color: var(--el-color-primary);
    font-size: 16px;
  }

  span:first-of-type {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  span:last-of-type {
    flex-shrink: 0;
    color: var(--el-text-color-secondary);
  }
}

.drawer-bg {
  background: #000;
  opacity: 0.3;
  width: 100%;
  position: fixed;
  z-index: 1000;
  top: $headerHeight;
  right: 0;
  bottom: 0;
  left: 0;
}

.fixed-header {
  position: relative;
  z-index: 1002;
  flex: 0 0 $headerHeight;
  width: 100%;
  min-width: 0;
}

.mobile .fixed-header {
  width: 100%;
}

@media screen and (min-width: 768px) and (max-width: 1200px) and (any-pointer: coarse) {
  .app-wrapper {
    --page-inline-padding: 12px;
  }
}

@media screen and (max-width: 767px) {
  .app-wrapper {
    --page-inline-padding: 12px;
    --page-content-top-padding: 10px;
    --page-content-bottom-padding: 14px;
  }
}

@media screen and (max-width: 480px) {
  .app-wrapper {
    --page-inline-padding: 8px;
    --page-content-bottom-padding: 10px;
  }
}

@media print {
  .disabled-when-print {
    display: none;
    width: 100%;
  }
  .enabled-when-print {
    display: inherit !important;
  }
  .print-margin {
    margin-top: 10px;
  }
  .drawer-bg {
    display: none;
  }
  .main-container {
    margin-left: 0 !important;
  }
  //.fixed-header{
  //  width: 100% !important;
  //}
}
</style>
