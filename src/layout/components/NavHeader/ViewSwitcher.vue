<template>
  <el-dropdown
    ref="dropdown"
    class="nav-title"
    :trigger="isMobile ? 'click' : 'hover'"
    :placement="isMobile ? 'bottom-start' : 'right-start'"
    :popper-options="popperOptions"
    :show-timeout="180"
    :hide-timeout="160"
    max-height="calc(100dvh - 150px)"
    popper-class="view-switcher-popper"
    @command="handleSelectView"
    @visible-change="visible = $event"
  >
    <button
      class="switch-view"
      :class="{ 'is-pointer': pointerInteraction }"
      type="button"
      aria-haspopup="menu"
      :aria-expanded="visible"
      :aria-label="[title, $t('ChangeViewHelpText')].join(' · ')"
      @pointerenter="markPointerInteraction"
      @click="openOnDesktop"
    >
      <span v-if="!collapsed" class="text-overflow">{{ title }}</span>
      <svg-icon class="view-icon" icon-class="nav-switch" aria-hidden="true" />
    </button>
    <template #dropdown>
      <el-dropdown-menu class="view-menu">
        <el-dropdown-item
          v-for="view of views"
          :key="view.name"
          class="submenu-item"
          :command="view"
          :aria-current="view.name === currentViewRoute.name ? 'true' : undefined"
        >
          <SidebarItemContent :icon="view.meta.icon" :title="view.meta.title" />
        </el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<script>
import { mapGetters } from 'vuex'
import inputModality, { markPointerInteraction } from '@/components/Settings/inputModality'
import store from '@/store'
import { scopedLocalStorage as localStorage } from '@/utils/storage'
import { getFirstAccessibleChildPath } from '@/utils/vue'
import SidebarItemContent from '../NavLeft/Item.vue'

export default {
  name: 'ViewSwitcher',
  components: { SidebarItemContent },
  mixins: [inputModality],
  props: {
    collapsed: Boolean
  },
  data() {
    return {
      visible: false,
      pendingSwitch: null,
      popperOptions: {
        modifiers: [
          {
            name: 'offset',
            options: {
              offset: ({ placement }) => (placement === 'right-start' ? [15, 8] : [0, 12])
            }
          }
        ]
      }
    }
  },
  computed: {
    ...mapGetters(['currentViewRoute', 'viewRoutes', 'isMobile', 'sidebar']),
    title() {
      return this.currentViewRoute.meta?.title || ''
    },
    views() {
      return this.viewRoutes.filter((item) => {
        let show = item.meta?.showNavSwitcher
        if (typeof show === 'function') {
          show = show()
        }
        return show
      })
    }
  },
  watch: {
    isMobile() {
      this.$refs.dropdown?.handleClose()
    },
    'sidebar.opened'() {
      this.$refs.dropdown?.handleClose()
    }
  },
  methods: {
    markPointerInteraction,
    openOnDesktop() {
      if (!this.isMobile && !this.visible) this.$refs.dropdown.handleOpen()
    },
    getViewTarget(viewRoute) {
      if (!viewRoute || typeof viewRoute !== 'object') {
        return '/'
      }

      const redirect = viewRoute.redirect
      if (typeof redirect === 'string' && redirect) {
        return redirect
      }
      if (redirect && typeof redirect === 'object') {
        return redirect
      }

      const rootPath = viewRoute.meta?.fullPath || viewRoute.path
      const firstChildPath = getFirstAccessibleChildPath(rootPath)
      return firstChildPath || rootPath || '/'
    },
    async handleSelectView(viewRoute) {
      const routeTarget = this.getViewTarget(viewRoute)
      localStorage.setItem('preView', viewRoute.name)
      const token = Symbol()
      this.pendingSwitch = token
      try {
        // Next 之前要重置 init 状态，否则这些路由守卫就不走了
        await store.dispatch('app/reset')
        await this.$router.push(routeTarget)
      } finally {
        if (this.pendingSwitch === token) this.pendingSwitch = null
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.nav-title {
  display: flex;
  width: 100%;
  height: var(--page-heading-height);
  border-bottom: 1px solid var(--menu-border, var(--panel-border-color, var(--el-border-color)));
}

.switch-view {
  display: flex;
  width: 100%;
  min-width: 0;
  align-items: center;
  gap: 12px;
  padding: 0 20px;
  border: 0;
  outline: 0;
  background: var(--menu-bg);
  color: var(--menu-text);
  font: inherit;
  font-size: 16px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;

  .view-icon {
    flex: none;
    width: 16px;
    height: 16px;
    color: var(--color-icon-primary);
  }

  @media (hover: hover) and (pointer: fine) {
    &:hover .view-icon {
      color: var(--menu-text-active);
    }
  }

  &:not(:has(.text-overflow)) {
    justify-content: center;
    padding: 0;
  }

  .text-overflow {
    flex: 1;
    min-width: 0;
  }

  &:not(.is-pointer):focus-visible {
    outline: 2px solid var(--menu-text-active);
    outline-offset: -3px;
  }
}
</style>
