<template>
  <el-dropdown-item
    class="account-submenu-trigger"
    aria-haspopup="menu"
    :aria-expanded="visible"
    @click.prevent="open"
    @keydown.capture="handleTriggerKeydown"
  >
    <span ref="triggerLabel" class="account-submenu-label">
      <svg-icon :icon-class="icon" />
      <span>{{ label }}</span>
      <el-icon class="account-submenu-arrow"><ArrowRight /></el-icon>
    </span>
  </el-dropdown-item>
  <el-dropdown
    ref="submenu"
    class="account-submenu-controller"
    virtual-triggering
    :virtual-ref="triggerElement"
    :append-to="parentPopper"
    :show-arrow="false"
    :show-timeout="100"
    :hide-timeout="100"
    :trigger-keys="[]"
    max-height="calc(100dvh - 24px)"
    :popper-options="popperOptions"
    placement="left-start"
    trigger="hover"
    popper-class="nav-header-dropdown account-submenu"
    @command="handleCommand"
    @visible-change="handleVisibleChange"
  >
    <template #dropdown>
      <el-dropdown-menu
        ref="submenuMenu"
        @focus="handleMenuFocus"
        @keydown.capture="handleSubmenuKeydown"
      >
        <el-dropdown-item
          v-for="item in options"
          :key="item.value"
          :command="item.value"
          :class="['account-submenu-item', { 'is-active': value === item.value }]"
          :aria-label="`${label}: ${item.label}`"
          :aria-current="value === item.value ? 'true' : undefined"
        >
          <svg-icon v-if="item.icon" :icon-class="item.icon" />
          <span>{{ item.label }}</span>
          <svg-icon class="account-submenu-check" icon-class="tree-check" />
        </el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<script>
export default {
  name: 'AccountSubmenu',
  props: {
    icon: { type: String, required: true },
    label: { type: String, required: true },
    value: { type: String, required: true },
    options: { type: Array, required: true }
  },
  emits: ['open', 'command'],
  data() {
    return {
      triggerElement: null,
      parentPopper: null,
      visible: false,
      focusOnOpen: false,
      popperOptions: {
        modifiers: [
          { name: 'flip', options: { fallbackPlacements: ['right-start'] } },
          { name: 'preventOverflow', options: { altAxis: true, padding: 4, tether: false } }
        ]
      }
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
      // Element Plus focuses the menu after its opening transition, except on a quick reopen.
      if (this.focusOnOpen && this.visible) this.focusSelected()
    },
    close() {
      this.focusOnOpen = false
      this.$refs.submenu?.handleClose()
    },
    handleVisibleChange(visible) {
      this.visible = visible
      if (visible) this.$emit('open')
    },
    handleMenuFocus() {
      // Let Element Plus finish setting up its focus trap before focusing an option.
      if (this.focusOnOpen) requestAnimationFrame(this.focusSelected)
    },
    focusSelected() {
      if (!this.focusOnOpen) return
      this.focusOnOpen = false
      const menu = this.$refs.submenuMenu?.$el
      const selected = menu?.querySelector('[aria-current="true"]')
      const item = selected || menu?.querySelector('[role="menuitem"]')
      item?.focus({ preventScroll: true })
      item?.scrollIntoView({ block: 'nearest' })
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
    handleCommand(value, item, event) {
      this.$emit('command', value, event?.type === 'keydown')
    }
  }
}
</script>

<style lang="scss">
.nav-account-dropdown .account-submenu-controller {
  display: none;
}

// Keep the submenu open while crossing the gap to the parent menu.
.account-submenu::before {
  content: '';
  position: absolute;
  inset-block: 0;
  width: 13px;
}

.account-submenu[data-popper-placement^='left']::before {
  left: 100%;
}

.account-submenu[data-popper-placement^='right']::before {
  right: 100%;
}

.nav-account-dropdown .account-submenu-label {
  display: flex;
  align-items: center;
  gap: inherit;
  width: 100%;

  .account-submenu-arrow {
    flex: 0 0 auto;
    margin: 0 0 0 auto;
    font-size: 12px;
  }
}

.account-submenu.el-dropdown__popper .account-submenu-item {
  > span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .account-submenu-check {
    width: 16px;
    height: 16px;
    margin-left: auto;
  }

  &:not(.is-active) .account-submenu-check {
    visibility: hidden;
  }
}
</style>
