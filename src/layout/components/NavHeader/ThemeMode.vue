<template>
  <el-dropdown-item
    class="theme-mode-submenu-trigger"
    @click.prevent="open"
    @keydown.capture="handleTriggerKeydown"
  >
    <span ref="triggerLabel" class="theme-mode-submenu-label">
      <el-icon><component :is="currentIcon" /></el-icon>
      <span>{{ $t('ColorMode') }}</span>
      <el-icon class="theme-mode-submenu-arrow"><ArrowRight /></el-icon>
    </span>
  </el-dropdown-item>
  <el-dropdown
    ref="submenu"
    class="theme-mode-submenu-controller"
    virtual-triggering
    :virtual-ref="triggerElement"
    :append-to="parentPopper"
    :show-arrow="false"
    :show-timeout="50"
    :hide-timeout="180"
    :popper-options="popperOptions"
    placement="left-start"
    trigger="hover"
    popper-class="nav-header-dropdown theme-mode-submenu"
    @command="handleCommand"
    @visible-change="handleVisibleChange"
  >
    <template #dropdown>
      <el-dropdown-menu ref="submenuMenu" @keydown.capture="handleSubmenuKeydown">
        <el-dropdown-item
          v-for="item in options"
          :key="item.value"
          :command="item.value"
          :class="['theme-mode-menu-item', { 'is-active': themeMode === item.value }]"
          :aria-label="`${$t('ColorMode')}: ${item.label}`"
          :aria-current="themeMode === item.value ? 'true' : undefined"
        >
          <el-icon><component :is="item.icon" /></el-icon>
          <span>{{ item.label }}</span>
          <el-icon v-if="themeMode === item.value" class="theme-mode-check"><Check /></el-icon>
        </el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<script>
import { mapGetters } from 'vuex'

export default {
  name: 'ThemeMode',
  emits: ['command'],
  data() {
    return {
      triggerElement: null,
      parentPopper: null,
      focusOnOpen: false,
      popperOptions: {
        modifiers: [{ name: 'flip', options: { fallbackPlacements: ['right-start'] } }]
      }
    }
  },
  computed: {
    ...mapGetters(['themeMode', 'resolvedTheme']),
    currentIcon() {
      return this.resolvedTheme === 'dark' ? 'Moon' : 'Sunny'
    },
    options() {
      return [
        { value: 'light', label: this.$t('ColorModeLight'), icon: 'Sunny' },
        { value: 'dark', label: this.$t('ColorModeDark'), icon: 'Moon' },
        { value: 'auto', label: this.$t('FollowSystem'), icon: 'Monitor' }
      ]
    }
  },
  mounted() {
    this.triggerElement = this.$refs.triggerLabel.closest('.el-dropdown-menu__item')
    // Keep the flyout inside the parent popper so pointer travel does not close
    // the user menu, while avoiding its scrolling wrapper's clipping boundary.
    this.parentPopper = this.triggerElement.closest('.el-dropdown__popper')
  },
  methods: {
    open(keyboard = false) {
      this.focusOnOpen = keyboard === true
      this.$refs.submenu?.handleOpen()
      if (this.focusOnOpen) {
        this.$nextTick(() => {
          // A quick reopen can cancel the closing delay without another
          // visible-change event. Restore submenu focus in that case too.
          if (this.$refs.submenuMenu?.$el.getClientRects().length) this.focusSelected()
        })
      }
    },
    close() {
      this.focusOnOpen = false
      this.$refs.submenu?.handleClose()
    },
    handleVisibleChange(visible) {
      if (!visible || !this.focusOnOpen) return
      this.$nextTick(this.focusSelected)
    },
    focusSelected() {
      this.focusOnOpen = false
      const menu = this.$refs.submenuMenu?.$el
      const selected = menu?.querySelector('[aria-current="true"]')
      ;(selected || menu?.querySelector('[role="menuitem"]'))?.focus({ preventScroll: true })
    },
    handleTriggerKeydown(event) {
      if (!['ArrowRight', 'Enter', ' '].includes(event.key)) return
      event.preventDefault()
      event.stopImmediatePropagation()
      this.open(true)
    },
    handleSubmenuKeydown(event) {
      if (!['ArrowLeft', 'Escape'].includes(event.key)) return
      event.preventDefault()
      event.stopImmediatePropagation()
      this.close()
      this.triggerElement?.focus({ preventScroll: true })
    },
    handleCommand(mode, item, event) {
      this.$emit('command', `theme:${mode}`, event?.type === 'keydown')
    }
  }
}
</script>

<style lang="scss">
.theme-mode-submenu-controller {
  display: none;
}

.nav-account-dropdown .theme-mode-submenu-label {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;

  .el-icon {
    flex: 0 0 auto;
    margin: 0;
    font-size: 14px;
  }

  .theme-mode-submenu-arrow {
    margin-left: auto;
    font-size: 12px;
  }
}

.theme-mode-submenu .theme-mode-menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 150px;

  &.is-active {
    color: var(--color-primary);
  }

  .el-icon {
    flex: 0 0 auto;
    margin: 0;
  }

  .theme-mode-check {
    margin-left: auto;
    color: var(--color-primary);
  }
}
</style>
