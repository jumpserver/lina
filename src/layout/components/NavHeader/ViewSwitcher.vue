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
      <span v-if="sidebar.opened || isMobile" class="text-overflow">{{ title }}</span>
      <svg-icon class="view-icon" icon-class="nav-switch" aria-hidden="true" />
    </button>
    <template #dropdown>
      <el-dropdown-menu class="view-menu">
        <el-dropdown-item
          v-for="view of views"
          :key="view.name"
          :command="view"
          :aria-current="view.name === currentViewRoute.name ? 'true' : undefined"
        >
          <svg-icon class="view-check" icon-class="tree-check" aria-hidden="true" />
          <svg-icon class="view-icon" :icon-class="view.meta.icon" aria-hidden="true" />
          <span>{{ view.meta.title }}</span>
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

export default {
  name: 'ViewSwitcher',
  mixins: [inputModality],
  data() {
    return {
      visible: false,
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
      // Next 之前要重置 init 状态，否则这些路由守卫就不走了
      await store.dispatch('app/reset')
      await this.$router.push(routeTarget)
    }
  }
}
</script>

<style lang="scss" scoped>
@use '@/styles/mixin';

.nav-title {
  display: flex;
  width: 100%;
  height: 50px;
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
    color: var(--switch-icon-color, var(--color-icon-primary));

    @media (prefers-reduced-motion: no-preference) {
      transition: color 120ms ease;
    }
  }

  // Keep the trigger highlighted while the pointer is in the floating menu.
  &[aria-expanded='true'],
  &:active {
    --switch-icon-color: var(--menu-text-active);
  }

  @media (hover: hover) and (pointer: fine) {
    &:hover {
      --switch-icon-color: var(--menu-text-active);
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

.switch-view .view-icon,
.view-menu .view-icon,
.view-menu .view-check {
  flex: none;
  width: 16px;
  height: 16px;
}

.view-menu {
  min-width: min(194px, calc(100vw - 24px));
  max-width: calc(100vw - 24px);
  padding: 8px 0;
  background: var(--menu-bg);

  .view-icon {
    margin-inline: 8px 12px;
  }

  :deep(.el-dropdown-menu__item) {
    --el-dropdown-menuItem-hover-color: var(--menu-text);

    min-height: 36px;
    padding: 6px 16px 6px 12px;
    border-radius: 4px;
    white-space: normal;
    overflow-wrap: anywhere;
    color: var(--menu-text);
    font-size: 13px;

    &:hover,
    &:focus {
      @include mixin.sidebar-row-background;
    }

    &:focus-visible:not(:hover) {
      outline: 2px solid var(--menu-text-active);
      outline-offset: -2px;
    }

    &:not([aria-current]) .view-check {
      visibility: hidden;
    }

    &[aria-current] {
      @include mixin.sidebar-row-active;
    }
  }
}
</style>
