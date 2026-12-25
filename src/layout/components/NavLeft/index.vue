<template>
  <div :class="{ collapsed: isCollapse }" class="left-side-wrapper">
    <div class="nav-header">
      <div v-if="showOrganization" class="sidebar-organization">
        <Organization :key="isCollapse" class="organization" :is-collapse="isCollapse" />
      </div>
      <ViewSwitcher />
      <!-- A view may add its own selector under the view switcher (the job console workspace). -->
      <div v-if="sidebarHeader" class="sidebar-view-header">
        <component :is="sidebarHeader" :is-collapse="isCollapse" />
      </div>
    </div>
    <el-scrollbar ref="menuScroll" class="menu-wrap">
      <el-menu
        ref="menu"
        active-text-color="var(--menu-text-active)"
        background-color="var(--menu-bg)"
        :collapse="isCollapse"
        :collapse-transition="false"
        :default-active="activeMenu"
        :default-openeds="defaultOpensMenu"
        text-color="var(--menu-text)"
        :unique-opened="false"
        class="left-menu"
        mode="vertical"
      >
        <sidebar-item
          v-for="route in navigationRoutes"
          :key="route.path"
          :base-path="route.path"
          :class="{ 'sidebar-bottom': route.meta?.sidebarBottom }"
          :collapse="isCollapse"
          :item="route"
        />
      </el-menu>
    </el-scrollbar>
    <div class="sidebar-footer">
      <button
        class="sidebar-collapse-button"
        type="button"
        :aria-expanded="sidebar.opened"
        :aria-label="$t(isCollapse ? 'ExpandSidebar' : 'CollapseSidebar')"
        :title="$t(isCollapse ? 'ExpandSidebar' : 'CollapseSidebar')"
        @click="toggleSideBar"
      >
        <svg-icon
          aria-hidden="true"
          class="sidebar-collapse-icon"
          :icon-class="isCollapse ? 'sidebar-panel' : 'sidebar-panel-expanded'"
        />
      </button>
    </div>
  </div>
</template>

<script>
import { mapGetters } from 'vuex'
import SidebarItem from './SidebarItem'
import ViewSwitcher from '../NavHeader/ViewSwitcher'
import Organization from '../NavHeader/Organization'

export default {
  components: {
    SidebarItem,
    ViewSwitcher,
    Organization
  },
  props: {
    showOrganization: Boolean
  },
  provide() {
    return { getSidebarMenu: () => this.$refs.menu }
  },
  computed: {
    ...mapGetters(['currentViewRoute', 'sidebar', 'isMobile']),
    navigationRoutes() {
      const routes = this.currentViewRoute.children || []
      if (this.currentViewRoute.meta?.view === 'jobs') {
        return routes.filter((route) => route.name === 'OpsWorkspaceSettings')
      }
      if (this.currentViewRoute.meta?.view === 'tickets') {
        return routes.filter((route) => route.path === '/tickets/workflows')
      }
      return routes
    },
    sidebarHeader() {
      return this.currentViewRoute?.meta?.sidebarHeader || null
    },
    defaultOpensMenu() {
      return []
    },
    activeMenu() {
      const route = this.$route
      const { meta, path } = route
      // if set path, the sidebar will highlight the path you set
      if (!meta.activeMenu && !meta.hidden) {
        return path
      }
      if (meta.activeMenu) {
        return meta.activeMenu
      }
      // hidden 路由且未显式指定 activeMenu:用当前路径剥掉动态 id 段,高亮父级菜单
      // 注意:vue-router 5 的 router.resolve() 直接返回路由对象,没有 .location(VR3 才有)
      let locPath = path
      const parmaId = route.params?.id
      if (parmaId) {
        locPath = locPath.replace('/' + parmaId, '')
      }
      if (locPath.endsWith('/')) {
        locPath = locPath.slice(0, locPath.length - 1)
      }
      this.$log.debug('Active menu path3: ', locPath)
      return locPath
    },
    isCollapse() {
      // Mobile hides the whole panel, so keep nested links inside it while it slides away.
      return !this.isMobile && !this.sidebar.opened
    }
  },
  watch: {
    activeMenu: 'revealActiveMenu',
    isCollapse: 'revealActiveMenu'
  },
  mounted() {
    this.revealActiveMenu()
    // The menu selects the clicked item before a route guard can cancel it.
    this.removeMenuGuard = this.$router.afterEach((_to, _from, failure) => {
      if (failure) this.$refs.menu?.updateActiveIndex(this.activeMenu)
    })
  },
  beforeUnmount() {
    this.removeMenuGuard?.()
  },
  methods: {
    async revealActiveMenu() {
      await this.$nextTick()
      const wrap = this.$refs.menuScroll?.wrapRef
      const selected = wrap?.querySelector('.el-menu-item.is-active')
      if (!selected?.offsetHeight) return
      // Only move the menu, and only if the active link lies outside its viewport.
      const item = selected.getBoundingClientRect()
      const bounds = wrap.getBoundingClientRect()
      if (item.top < bounds.top) wrap.scrollTop += item.top - bounds.top
      if (item.bottom > bounds.bottom) wrap.scrollTop += item.bottom - bounds.bottom
    },
    toggleSideBar() {
      this.$store.dispatch('app/toggleSideBar')
    }
  }
}
</script>
<style lang="scss" scoped>
.left-side-wrapper {
  .nav-header {
    display: flex;
    flex: none;
    flex-wrap: wrap;
    justify-content: center;
    align-items: center;

    .sidebar-organization,
    .sidebar-view-header {
      container-type: inline-size;
      width: 100%;
      padding: 0 8px;
      background: var(--menu-bg);

      :deep(.organization) {
        --nav-control-radius: var(--list-corner-radius, 4px);
        height: 40px;
        width: 100%;

        .el-select__wrapper {
          width: 100%;
          background: var(--el-fill-color);

          &.is-hovering,
          &.is-focused {
            background: var(--el-fill-color-dark);
          }
        }

        .el-select__placeholder,
        .el-select__input {
          color: var(--menu-text);
        }

        .el-select__placeholder.is-transparent {
          opacity: 0.75;
        }

        .el-select__prefix .svg-icon {
          margin-right: 0 !important;
          color: var(--menu-text-active) !important;
        }

        .el-select__caret {
          color: var(--menu-text) !important;
          opacity: 0.7;
        }

        // Use the space above the view switcher, independent of viewport width.
        @container (max-width: 80px) {
          .el-select__wrapper {
            justify-content: center;
            gap: 0;
            padding-inline: 0;
          }

          .el-select__selection {
            flex: none;
            width: 0;
            overflow: hidden;
          }

          .el-select__suffix {
            display: none;
          }
        }
      }
    }
  }

  // A bottom item stays in the scrollable menu on short screens.
  .menu-wrap:has(.sidebar-bottom) {
    :deep(.el-scrollbar__view),
    .left-menu {
      display: flex;
      flex-direction: column;
    }

    :deep(.el-scrollbar__view) {
      min-height: 100%;
    }

    .left-menu {
      flex: 1 0 auto;
    }

    .sidebar-bottom {
      margin-top: auto;
      padding-top: 8px;
      border-top: 1px solid var(--menu-border, var(--el-border-color));

      & + .sidebar-bottom {
        margin-top: 0;
        padding-top: 0;
        border-top: none;
      }
    }
  }

  .sidebar-footer {
    display: flex;
    flex: 0 0 var(--sidebar-footer-height, 44px);
    align-items: center;
    min-width: 0;
    padding: 0 8px;
    border-top: 1px solid var(--menu-border, var(--panel-border-color, var(--el-border-color)));
    background-color: var(--menu-bg);
  }

  .sidebar-collapse-button {
    display: flex;
    align-items: center;
    justify-content: flex-start;
    width: 100%;
    height: 32px;
    min-width: 0;
    padding: 0 8px;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: var(--menu-text);
    font-size: 13px;
    cursor: pointer;
    transition: background-color 0.12s;

    .sidebar-collapse-icon {
      flex: 0 0 auto;
      width: 20px;
      height: 20px;
      font-size: 20px;

      html:not(.dark) & {
        opacity: 0.72;
      }
    }

    &:hover {
      background-color: var(--sidebar-hover-bg);
    }

    &:active {
      background-color: var(--el-color-primary-light-9);
    }

    &:focus-visible {
      outline: 2px solid var(--menu-text-active);
      outline-offset: 1px;
    }
  }

  &.collapsed {
    .sidebar-collapse-button {
      justify-content: center;
      padding: 0;
    }
  }
}
</style>
