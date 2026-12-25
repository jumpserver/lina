<template>
  <div :class="classObj" class="app-wrapper" @keydown.esc="closeMobileMenu">
    <div
      v-if="device === 'mobile' && sidebar.opened"
      class="drawer-bg"
      @click="handleClickOutside"
    />
    <div :class="{ 'fixed-header': fixedHeader }" class="disabled-when-print">
      <NavHeader
        :organization-enabled="showOrganization"
        :show-organization="showOrganization && organizationPlacement === 'header'"
        @organization-placement="organizationPlacement = $event"
      />
    </div>
    <div :class="{ hasTagsView: needTagsView }" class="main-container">
      <NavLeft
        :show-organization="showOrganization && organizationPlacement === 'sidebar'"
        :inert="device === 'mobile' && !sidebar.opened"
        class="sidebar-container disabled-when-print"
      />
      <app-main :inert="device === 'mobile' && sidebar.opened" />
    </div>
  </div>
</template>

<script>
import { reactive } from 'vue'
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
    // Only sidebar links restore tabs. Direct links and history keep their own query.
    const tabs = reactive(new Map())
    const key = (path) => {
      const { currentUser, currentOrg, preOrg } = this.$store.getters
      const org = currentOrg?.autoEnter ? preOrg || currentOrg : currentOrg
      return `${currentUser?.id}:${org?.id}:${path.replace(/\/+$/, '')}`
    }
    return {
      sidebarTabs: {
        get: (path) => tabs.get(key(path)),
        set(path, tab) {
          if (tab) tabs.set(key(path), tab)
          else tabs.delete(key(path))
        }
      }
    }
  },
  setup() {
    useResizeHandler()
  },
  data() {
    return { organizationPlacement: null }
  },
  computed: {
    showOrganization() {
      return this.$route.meta?.showOrganization !== false && this.$hasLicense()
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
      return {
        hideSidebar: !this.sidebar.opened,
        openSidebar: this.sidebar.opened,
        withoutAnimation: this.sidebar.withoutAnimation,
        mobile: this.device === 'mobile'
      }
    }
  },
  watch: {
    'sidebar.opened'(opened) {
      if (this.device !== 'mobile' || !opened) return
      this.$nextTick(() => this.$el.querySelector('.switch-view')?.focus({ preventScroll: true }))
    }
  },
  methods: {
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
  --page-inline-padding: 20px;
  --page-content-top-padding: 12px;
  --page-content-bottom-padding: 22px;
  --page-section-gap: 8px;
  --sidebar-footer-height: 44px;

  &.mobile.openSidebar {
    position: fixed;
    inset: 0;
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
