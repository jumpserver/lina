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
    <router-link :to="to" custom v-slot="{ href, navigate }">
      <a v-bind="$attrs" :href="href" :aria-label="label" @click="navigate">
        <el-menu-item
          :class="{ 'submenu-title-noDropdown': !isNest, 'level1-menu': !isNest }"
          :index="menuIndex || to"
          class="submenu-item level2-menu"
        >
          <item :icon="icon" :title="label" />
        </el-menu-item>
      </a>
    </router-link>
  </el-tooltip>
</template>

<script>
import Item from './Item.vue'

export default {
  name: 'SidebarMenuLink',
  inheritAttrs: false,
  components: { Item },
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
