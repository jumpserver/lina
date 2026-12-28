<template>
  <TabPage v-model:active-menu="activeMenu" :submenu="submenu">
    <keep-alive>
      <component :is="activeMenu" />
    </keep-alive>
  </TabPage>
</template>

<script>
import { featureTabs } from '@/views/settings/menuTabs'
import TabPage from '@/layout/components/TabPage/index.vue'
import { redirectLegacyFeatureSettings } from '@/router/settings/legacy-feature'
import Vault from './Vault/index.vue'
import Ticket from './Ticket.vue'
import Ops from './Ops.vue'
import VirtualApp from './VirtualApp.vue'
import SSHCA from './SSHCA.vue'

export default {
  name: 'Feature',
  components: { TabPage, Vault, Ticket, Ops, VirtualApp, SSHCA },
  beforeRouteUpdate: redirectLegacyFeatureSettings,
  data() {
    return {
      activeMenu: 'Ticket',
      submenu: featureTabs(this)
    }
  }
}
</script>
