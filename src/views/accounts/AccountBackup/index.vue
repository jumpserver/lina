<template>
  <TabPage v-model:active-menu="config.activeMenu" :submenu="config.submenu" />
</template>

<script>
import { backupTabs } from '@/views/accounts/menuTabs'
import { TabPage } from '@/layout/components'
import { mapGetters } from 'vuex'

export default {
  name: 'Index',
  components: {
    TabPage
  },
  data() {
    return {
      config: {
        activeMenu: 'AccountBackupList',
        submenu: backupTabs(this)
      }
    }
  },
  computed: {
    ...mapGetters(['hasValidLicense'])
  }
}
</script>
