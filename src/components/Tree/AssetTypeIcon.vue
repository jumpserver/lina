<template>
  <TreePlatformIcon
    v-if="data.meta?.type === 'platform'"
    :src="platformIcon"
    class="x-tree__node-icon tree-type-icon"
  />
  <svg-icon v-else :icon-class="nodeIcon" class="x-tree__node-icon tree-type-icon" />
</template>

<script>
import { assetCategoryIcons, assetTypeIcon } from '@/icons/assetCategoryIcons'
import { loadPlatformIcon } from '@/utils/jms/index'
import TreePlatformIcon from './TreePlatformIcon.vue'

export default {
  name: 'AssetTypeIcon',
  components: { TreePlatformIcon },
  props: {
    data: { type: Object, required: true },
    parentType: String,
    platform: Object
  },
  computed: {
    nodeIcon() {
      const { type, category, _type } = this.data.meta || {}
      if (type === 'category') return assetCategoryIcons[category] || assetCategoryIcons.custom
      // A type can be a leaf in the workbench and in filtered results.
      if (type === 'type') {
        return assetTypeIcon(_type, category) || 'nav-tag'
      }
      return assetCategoryIcons.all
    },
    platformIcon() {
      const { data, platform, parentType } = this
      return loadPlatformIcon(
        platform?.name || data.title || data.name,
        platform?.type?.value || platform?.type || parentType,
        data.meta?.data?.icon_url || data.icon_url || platform?.icon_url
      )
    }
  }
}
</script>

<style scoped>
svg.x-tree__node-icon.tree-type-icon {
  display: block;
  flex: none;
  width: var(--x-tree-icon-size, 14px);
  height: var(--x-tree-icon-size, 14px);
  color: var(--el-color-primary);
}
</style>
