<template>
  <div :class="{ collapsed: isCollapse }" class="left-side-wrapper">
    <div class="nav-header">
      <div v-if="showOrganization" class="sidebar-organization">
        <Organization :key="isCollapse" class="organization" />
      </div>
      <ViewSwitcher ref="viewSwitcher" :collapsed="isCollapse" />
    </div>
    <el-scrollbar ref="menuScroll" class="menu-wrap">
      <el-menu
        ref="menu"
        active-text-color="var(--menu-text-active)"
        background-color="var(--menu-bg)"
        :class="{ 'is-pointer': isCollapse && pointerInteraction }"
        :collapse="isCollapse"
        :collapse-transition="false"
        :default-active="activeMenu"
        :default-openeds="defaultOpensMenu"
        text-color="var(--menu-text)"
        :unique-opened="false"
        class="left-menu"
        mode="vertical"
        :popper-class="
          pointerInteraction ? 'sidebar-submenu-popper is-pointer' : 'sidebar-submenu-popper'
        "
        @pointerover="isCollapse && markPointerInteraction()"
      >
        <sidebar-item
          v-for="route in currentViewRoute.children"
          :key="route.path"
          :base-path="route.path"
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
        :aria-label="$t(sidebar.opened ? 'CollapseSidebar' : 'ExpandSidebar')"
        v-button-tooltip="$t(sidebar.opened ? 'CollapseSidebar' : 'ExpandSidebar')"
        @click="toggleSideBar"
      >
        <svg-icon
          aria-hidden="true"
          class="sidebar-collapse-icon"
          :icon-class="sidebar.opened ? 'sidebar-panel-expanded' : 'sidebar-panel'"
        />
      </button>
    </div>
  </div>
</template>

<script>
import { mapGetters } from 'vuex'
import { isNavigationFailure, NavigationFailureType } from 'vue-router'
import inputModality, { markPointerInteraction } from '@/components/Settings/inputModality'
import SidebarItem from './SidebarItem'
import ViewSwitcher from '../NavHeader/ViewSwitcher'
import Organization from '../NavHeader/Organization'

export default {
  components: {
    SidebarItem,
    ViewSwitcher,
    Organization
  },
  mixins: [inputModality],
  props: {
    showOrganization: Boolean
  },
  provide() {
    return { getSidebarMenu: () => this.$refs.menu }
  },
  computed: {
    ...mapGetters(['currentViewRoute', 'sidebar', 'isMobile']),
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
      // Keep the new view's menu open until a page is chosen, including its landing page.
      if (!this.isMobile || !this.sidebar.opened || this.$refs.viewSwitcher?.pendingSwitch) return
      if (failure && !isNavigationFailure(failure, NavigationFailureType.duplicated)) return
      this.$store.dispatch('app/closeSideBar', { withoutAnimation: false })
    })
  },
  beforeUnmount() {
    this.removeMenuGuard?.()
  },
  methods: {
    markPointerInteraction,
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

    .sidebar-organization {
      container-type: inline-size;
      width: 100%;
      padding: 0 8px;
      background: var(--menu-bg);

      :deep(.organization) {
        --nav-control-radius: var(--list-corner-radius, 4px);
        --org-control-bg: var(--el-fill-color);
        --org-control-hover-bg: var(--el-fill-color-dark);
        height: 40px;
        width: 100%;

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

        .el-select__suffix {
          display: none;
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
        }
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
    padding: 0 9px;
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
      background-color: var(--dropdown-pressed-bg);
      transition-duration: 0s;
    }

    &:focus-visible {
      outline: 2px solid var(--menu-text-active);
      outline-offset: 1px;
    }
  }
}
</style>
