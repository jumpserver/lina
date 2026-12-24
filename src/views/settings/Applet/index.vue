<template>
  <TabPage v-model:active-menu="activeMenu" :submenu="submenu" :content-centered="false">
    <keep-alive>
      <component :is="activeMenu" />
    </keep-alive>
  </TabPage>
</template>

<script>
import { TabPage } from '@/layout/components'
import Applets from './Applet/AppletList'
import AppletHosts from './AppletHost/AppletHostList'
import VirtualApp from './VirtualApp/VirtualAppList'
import AppProvider from './AppProvider/AppProviderList'
import store from '@/store'

export default {
  name: 'Applet',
  components: {
    TabPage,
    Applets,
    AppletHosts,
    VirtualApp,
    AppProvider
  },
  data() {
    return {
      activeMenu: 'Applets',
      submenu: [
        {
          title: this.$t('Applets'),
          name: 'Applets',
          helpTip: this.$t('AppletHelpText'),
          hidden: () => !this.$hasPerm('terminal.view_applet')
        },
        {
          title: this.$t('AppletHosts'),
          name: 'AppletHosts',
          helpTip: this.$t('AppletHostSelectHelpMessage'),
          hidden: () => !this.$hasPerm('terminal.view_applethost')
        },
        {
          title: this.$t('VirtualApp'),
          name: 'VirtualApp',
          hidden: () => {
            return (
              !store.getters.publicSettings['VIRTUAL_APP_ENABLED'] ||
              !this.$store.getters.hasValidLicense ||
              !this.$hasPerm('terminal.view_virtualapp')
            )
          }
        },
        {
          title: this.$t('AppProvider'),
          name: 'AppProvider',
          helpTip: this.$t('AppProviderHelpMessage'),
          hidden: () => {
            return (
              !store.getters.publicSettings['VIRTUAL_APP_ENABLED'] ||
              !this.$store.getters.hasValidLicense ||
              !this.$hasPerm('terminal.view_appprovider')
            )
          }
        }
      ]
    }
  }
}
</script>
