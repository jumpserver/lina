<template>
  <div @keydown.up.down="stepMenu">
    <div v-if="item.group" class="group-title">
      <el-divider v-if="collapse" />
      <span v-else>{{ item.title }}</span>
      <sidebar-item
        v-for="child in item.children"
        :key="child.index"
        :collapse="collapse"
        :item="child"
        :active="active"
        class="nest-menu"
      />
    </div>
    <el-sub-menu
      v-else-if="item.children"
      ref="subMenu"
      :index="item.index"
      :data-menu-index="item.index"
      :expand-close-icon="SidebarChevron"
      :expand-open-icon="SidebarChevron"
      :collapse-close-icon="SidebarChevron"
      :collapse-open-icon="SidebarChevron"
      :teleported="true"
      class="el-submenu-sidebar submenu-item"
      :class="levelClass"
      tabindex="0"
      :aria-label="item.title"
      aria-haspopup="menu"
      @click="onSubmenuClick"
      @keydown.enter.self.prevent="toggleSubmenu"
      @keydown.space.self.prevent="toggleSubmenu"
      @keydown.right.self="onRight"
      @keydown.left.self="closeSubmenu"
      @keydown.esc.self="closeSubmenu"
    >
      <template #title>
        <item :icon="item.icon" :title="item.title" />
      </template>
      <div
        ref="subMenuLinks"
        @pointerover="collapse && markPointerInteraction()"
        @keydown.esc="closeSubmenu"
        @keydown.left="closeSubmenu"
        @focusout.stop="onSubmenuFocusOut"
      >
        <sidebar-item
          v-for="child in item.children"
          :key="child.index"
          :item="child"
          :level="level + 1"
          :active="active"
          :collapse="collapse"
          class="nest-menu"
        />
      </div>
    </el-sub-menu>
    <component
      :is="item.disabled ? 'div' : AppLink"
      v-else
      v-button-tooltip="collapse && level === 1 && item.title"
      v-bind="item.disabled ? {} : { item, active: active === item.index }"
      :aria-label="item.title"
    >
      <el-menu-item
        :class="[levelClass, { 'submenu-title-noDropdown': level === 1 }]"
        :index="item.index"
        :disabled="item.disabled"
        class="submenu-item"
      >
        <item :icon="item.icon" :title="item.title" />
      </el-menu-item>
    </component>
  </div>
</template>

<script>
import { ref } from 'vue'
import { markPointerInteraction } from '@/components/Settings/inputModality'
import { useFixIOSBug } from '@/utils/vue/useFixIOSBug'
import Item from './Item'
import AppLink from './Link'
import SidebarChevron from './SidebarChevron.vue'

export default {
  name: 'SidebarItem',
  components: { Item },
  inject: ['getSidebarMenu'],
  props: {
    item: { type: Object, required: true },
    level: { type: Number, default: 1 },
    active: String,
    collapse: Boolean
  },
  setup() {
    const subMenu = ref(null)
    useFixIOSBug(subMenu)
    return { SidebarChevron, AppLink, subMenu }
  },
  computed: {
    levelClass() {
      return 'level' + this.level + '-menu'
    }
  },
  methods: {
    markPointerInteraction,
    stepMenu(event) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) {
        return
      }
      const current = event.target.closest('a, .el-submenu-sidebar')
      const panel = current?.closest('.left-menu, .el-menu--popup')
      if (!panel) return
      event.preventDefault()
      event.stopPropagation()
      // A closing group stays in the DOM until its transition finishes.
      const rows = Array.from(panel.querySelectorAll('a, .el-submenu-sidebar')).filter(
        (row) => !row.parentElement.closest('.el-submenu-sidebar:not(.is-opened)')
      )
      const next = rows[rows.indexOf(current) + (event.key === 'ArrowUp' ? -1 : 1)]
      if (!next) return
      next.focus({ preventScroll: true })
      const row = next.querySelector(':scope > .el-sub-menu__title') || next
      row.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      // Use the router link directly so the popover remains available for the next key.
      if (next.matches('a:not([target], [aria-current])')) next.click()
    },
    onSubmenuClick() {
      if (this.collapse && this.$hideButtonTooltips) void this.openSubmenu()
    },
    toggleSubmenu(event) {
      if (this.subMenu.opened) this.closeSubmenu(event)
      else void this.openSubmenu()
    },
    onRight(event) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      event.preventDefault()
      event.stopPropagation()
      if (!this.collapse && !this.subMenu.opened) {
        this.getSidebarMenu().open(this.item.index)
      } else {
        void this.openSubmenu()
      }
    },
    async openSubmenu() {
      this.getSidebarMenu().open(this.item.index)
      await this.$nextTick()
      this.$refs.subMenuLinks?.querySelector('a, .el-submenu-sidebar')?.focus()
    },
    closeSubmenu(event) {
      if (
        !this.subMenu.opened ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      ) {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      this.getSidebarMenu().close(this.item.index)
      this.subMenu.$el.focus({ preventScroll: true })
    },
    onSubmenuFocusOut(event) {
      // A nested popup is teleported beside its parent, not inside it.
      if (!this.collapse || event.currentTarget.contains(event.relatedTarget)) return
      if (event.relatedTarget?.closest('.sidebar-submenu-popper, .el-submenu-sidebar')) return
      this.getSidebarMenu().close(this.item.index)
    }
  }
}
</script>
