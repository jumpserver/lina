<template>
  <TabPage
    v-model:active-menu="activeMenu"
    :submenu="tab.submenu"
    :clear-query-keys-on-tab-change="treeQueryKeys"
  />
</template>

<script>
import { pamTabs } from '@/views/accounts/menuTabs'
import { TabPage } from '@/layout/components'
import { assetTreeQueryKeys } from '@/views/assets/Asset/AssetList/components/useAssetListTree'

export default {
  name: 'AssetAccountList',
  components: {
    TabPage
  },
  data() {
    return {
      activeMenu: 'account',
      treeQueryKeys: [...assetTreeQueryKeys, 'include_descendants', 'activeTreeTab'],
      tab: {
        submenu: pamTabs(this)
      }
    }
  }
}
</script>
