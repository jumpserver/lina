<template>
  <TabPage v-model:active-menu="config.activeMenu" :submenu="config.submenu" />
</template>

<script>
import { TabPage } from '@/layout/components'

export default {
  name: 'Index',
  components: {
    TabPage
  },
  data() {
    return {
      config: {
        activeMenu: 'AccountList',
        submenu: [
          {
            title: this.$t('GeneralAccounts'),
            name: 'AccountList',
            icon: 'nav-key',
            component: () => import('@/views/accounts/Account/AccountList.vue')
          },
          {
            title: this.$t('VirtualAccounts'),
            name: 'VirtualAccountList',
            icon: 'nav-key-virtual',
            component: () => import('@/views/accounts/VirtualAccount/VirtualList.vue'),
            helpTip: this.$t('VirtualAccountHelpMsg')
          }
        ]
      }
    }
  }
}
</script>
