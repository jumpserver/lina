<template>
  <el-tooltip
    :disabled="!collapse || $hideButtonTooltips"
    :persistent="false"
    :content="label"
    :trigger="['hover', 'focus']"
    :trigger-keys="[]"
    :show-after="200"
    placement="right"
  >
    <app-link v-bind="$attrs" :to="to" :aria-label="label">
      <el-menu-item
        :class="{ 'submenu-title-noDropdown': !isNest, 'level1-menu': !isNest }"
        :index="menuIndex || to"
        class="submenu-item level2-menu"
      >
        <item :icon="icon" :title="label" />
      </el-menu-item>
    </app-link>
  </el-tooltip>
</template>

<script>
import AppLink from './Link.vue'
import Item from './Item.vue'

export default {
  name: 'SidebarMenuLink',
  inheritAttrs: false,
  components: { AppLink, Item },
  props: {
    to: { type: [String, Object], required: true },
    menuIndex: String,
    label: String,
    icon: String,
    collapse: Boolean,
    isNest: Boolean
  }
}
</script>
