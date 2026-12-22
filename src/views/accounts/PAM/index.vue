<template>
  <TabPage
    v-model:active-menu="activeMenu"
    :submenu="tab.submenu"
    :clear-query-keys-on-tab-change="treeQueryKeys"
  />
</template>

<script>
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
        submenu: [
          {
            name: 'account',
            title: this.$t('PamTabs.Accounts'),
            icon: 'nav-key',
            hidden: !this.$hasPerm('accounts.view_account'),
            component: () => import('@/views/accounts/PAM/AccountList.vue')
          },
          {
            name: 'asset',
            title: this.$t('AssetManagement'),
            icon: 'nav-monitors',
            hidden: !this.$hasPerm('assets.view_asset'),
            component: () => import('@/views/accounts/PAM/AssetList.vue')
          },
          {
            name: 'AccountTemplateList',
            title: this.$t('AccountTemplate'),
            icon: 'nav-key-list',
            hidden: !this.$hasPerm('accounts.view_accounttemplate'),
            component: () => import('@/views/accounts/PAM/AccountTemplate.vue')
          }
        ]
      }
    }
  }
}
</script>
