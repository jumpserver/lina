<template>
  <TabPage v-model:active-menu="config.activeMenu" :submenu="config.submenu" />
</template>

<script>
import { accountTabs } from '@/views/accounts/menuTabs'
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
        submenu: accountTabs(this)
      }
    }
  }
}
</script>
