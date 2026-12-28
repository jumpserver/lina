<template>
  <TabPage
    v-model:active-menu="config.activeMenu"
    :clear-query-keys-on-tab-change="['command_filters']"
    :submenu="config.submenu"
  />
</template>

<script>
import { commandFilterTabs } from '@/views/acls/menuTabs'
import { TabPage } from '@/layout/components'

export default {
  name: 'Index',
  components: {
    TabPage
  },
  data() {
    return {
      config: {
        activeMenu: 'CommandFilterACL',
        submenu: commandFilterTabs(this)
      }
    }
  }
}
</script>
