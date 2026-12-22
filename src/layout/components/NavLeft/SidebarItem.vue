<template>
  <div v-if="!needHidden(item) && (item.alwaysShow || !allChildrenHidden(item))">
    <template
      v-if="
        hasOneShowingChild(item.children, item) &&
        (!onlyOneChild.children || onlyOneChild.noShowingChildren) &&
        !item.alwaysShow
      "
    >
      <el-tooltip
        v-if="onlyOneChild.meta"
        :disabled="!collapse || $hideButtonTooltips"
        :persistent="false"
        :content="getItemTitle(onlyOneChild)"
        :trigger="['hover', 'focus']"
        :trigger-keys="[]"
        :show-after="200"
        placement="right"
      >
        <app-link :to="resolvePath(onlyOneChild.path)" :aria-label="getItemTitle(onlyOneChild)">
          <el-menu-item
            :class="{ 'submenu-title-noDropdown': !isNest, 'level1-menu': !isNest }"
            :index="resolvePath(onlyOneChild.path)"
            class="submenu-item level2-menu"
          >
            <item
              :icon="onlyOneChild.meta.icon || (item.meta && item.meta.icon)"
              :title="getItemTitle(onlyOneChild)"
            />
          </el-menu-item>
        </app-link>
      </el-tooltip>
    </template>

    <div v-else>
      <div v-if="item.meta.level === 2" class="group-title" style="font-size: 12px">
        <el-divider v-if="collapse" />
        <span v-else>{{ getItemTitle(item) }}</span>
        <sidebar-item
          v-for="child in item.children"
          :key="child.path"
          :base-path="resolvePath(child.path)"
          :is-nest="true"
          :collapse="collapse"
          :item="child"
          class="nest-menu"
        />
      </div>
      <el-sub-menu
        v-else
        ref="subMenu"
        :index="resolvePath(item.path)"
        :expand-close-icon="TreeChevron"
        :expand-open-icon="TreeChevron"
        class="el-submenu-sidebar submenu-item level1-menu"
        tabindex="0"
        :aria-label="getItemTitle(item)"
        aria-haspopup="menu"
        @click="onSubmenuClick"
        @keydown.enter.self.prevent="toggleSubmenu"
        @keydown.space.self.prevent="toggleSubmenu"
        @keydown.right.self.prevent="openSubmenu"
        @keydown.esc.self="closeSubmenu"
      >
        <template #title>
          <item v-if="item.meta" :icon="item.meta && item.meta.icon" :title="getItemTitle(item)" />
        </template>
        <div
          ref="subMenuLinks"
          @pointerover="collapse && markPointerInteraction()"
          @keydown.esc="closeSubmenu"
          @keydown.left.prevent="closeSubmenu"
          @focusout="onSubmenuFocusOut"
        >
          <sidebar-item
            v-for="child in item.children"
            :key="child.path"
            :base-path="resolvePath(child.path)"
            :is-nest="true"
            :item="child"
            class="nest-menu"
          />
        </div>
      </el-sub-menu>
    </div>
  </div>
</template>

<script>
import path from 'path-browserify'
import { markPointerInteraction } from '@/components/Settings/inputModality'
import TreeChevron from '@/components/Tree/TreeChevron.vue'
import { isExternal } from '@/utils/secure'
import Item from './Item'
import AppLink from './Link'
import { useFixIOSBug } from '@/utils/vue/useFixIOSBug'
import { toSentenceCase } from '@/utils/common/index'
import { ref } from 'vue'

export default {
  name: 'SidebarItem',
  components: { Item, AppLink },
  inject: ['getSidebarMenu'],
  props: {
    // route object
    item: {
      type: Object,
      required: true
    },
    isNest: {
      type: Boolean,
      default: false
    },
    basePath: {
      type: String,
      default: ''
    },
    collapse: {
      type: Boolean,
      default: false
    }
  },
  setup() {
    const subMenu = ref(null)
    useFixIOSBug(subMenu)
    return {
      TreeChevron,
      subMenu
    }
  },
  data() {
    // To fix https://github.com/PanJiaChen/vue-admin-template/issues/237
    // TODO: refactor with render function
    this.onlyOneChild = null
    return {}
  },
  methods: {
    markPointerInteraction,
    onSubmenuClick() {
      // Element Plus only opens collapsed vertical submenus on hover.
      if (this.collapse && this.$hideButtonTooltips) void this.openSubmenu()
    },
    toggleSubmenu(event) {
      if (this.subMenu.opened) this.closeSubmenu(event)
      else void this.openSubmenu()
    },
    async openSubmenu() {
      this.getSidebarMenu().open(this.resolvePath(this.item.path))
      await this.$nextTick()
      this.$refs.subMenuLinks?.querySelector('a')?.focus()
    },
    closeSubmenu(event) {
      if (!this.subMenu.opened) return
      event.stopPropagation()
      this.getSidebarMenu().close(this.resolvePath(this.item.path))
      this.subMenu.$el.focus({ preventScroll: true })
    },
    onSubmenuFocusOut(event) {
      // In icon mode Element Plus teleports the links out of the sidebar.
      if (this.collapse && !event.currentTarget.contains(event.relatedTarget)) {
        this.getSidebarMenu().close(this.resolvePath(this.item.path))
      }
    },
    needHidden(item) {
      let hidden = item.hidden

      if (typeof item.hidden === 'function') {
        hidden = item.hidden()
      }
      return hidden
    },
    allChildrenHidden(item) {
      if (!item.children) {
        return false
      }
      for (const child of item.children) {
        if (!this.allChildrenHidden(child)) {
          return false
        }
      }
      return true
    },
    getItemTitle(item) {
      let title = item.meta.menuTitle || item.meta.title
      if (item.meta.level === 2 && item.children) {
        title = title.toUpperCase()
      } else {
        title = toSentenceCase(title)
      }
      return title
    },
    hasOneShowingChild(children = [], parent) {
      const showingChildren = children.filter((item) => {
        if (item.hidden) {
          return false
        } else {
          // Temp set(will be used if only has one showing child)
          this.onlyOneChild = item
          return true
        }
      })

      // When there is only one child router, the child router is displayed by default
      if (showingChildren.length === 1) {
        return true
      }

      // Show parent if there are no child router to display
      if (showingChildren.length === 0) {
        this.onlyOneChild = { ...parent, path: '', noShowingChildren: true }
        return true
      }

      return false
    },
    resolvePath(routePath) {
      if (isExternal(routePath)) {
        return routePath
      }
      if (isExternal(this.basePath)) {
        return this.basePath
      }
      return path.resolve(this.basePath, routePath)
    }
  }
}
</script>
