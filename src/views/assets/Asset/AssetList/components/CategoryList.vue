<template>
  <AssetTreeTable
    ref="assetTree"
    :url="url"
    :tree-setting="treeSetting"
    :table-config="list"
    @url-change="list.url = $event"
    @active-tree-ready="restoreTreeSelection"
    @tree-init-finish="restoreInitialSelection"
  >
    <template #table>
      <BaseList v-bind="$attrs" :category="category" :url="list.url" />
    </template>
  </AssetTreeTable>
</template>

<script>
import { AssetTreeTable } from '@/components'
import { useAssetListTree } from './useAssetListTree'
import BaseList from './BaseList'

export default {
  name: 'CategoryList',
  components: { AssetTreeTable, BaseList },
  inheritAttrs: false,
  props: {
    category: { type: String, required: true },
    url: { type: String, required: true }
  },
  setup(props) {
    return useAssetListTree(props.category, props.url)
  },
  data() {
    return {
      treeSetting: {
        typeTreeCategory: this.category,
        selectSyncToRoute: false
      }
    }
  }
}
</script>
