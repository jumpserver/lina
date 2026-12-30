<template>
  <TabPage v-model:active-menu="activeMenu" :submenu="submenu" :content-centered="false">
    <keep-alive>
      <component :is="activeMenu" />
    </keep-alive>
  </TabPage>
</template>

<script>
import { appletTabs } from '@/views/settings/menuTabs'
import { TabPage } from '@/layout/components'
import Applets from './Applet/AppletList'
import AppletHosts from './AppletHost/AppletHostList'
import { redirectLegacyAppletSettings } from '@/router/settings/legacy-applets'

export default {
  name: 'Applet',
  components: {
    TabPage,
    Applets,
    AppletHosts
  },
  beforeRouteUpdate: redirectLegacyAppletSettings,
  data() {
    return {
      activeMenu: 'Applets',
      submenu: appletTabs(this)
    }
  }
}
</script>
