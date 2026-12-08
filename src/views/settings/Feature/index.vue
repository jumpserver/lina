<template>
  <TabPage v-model:active-menu="activeMenu" :submenu="submenu" :help-tip="helpTip">
    <keep-alive>
      <component :is="activeMenu" />
    </keep-alive>
  </TabPage>
</template>

<script>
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
  computed: {
    helpTip() {
      if (this.activeMenu === 'Vault') return this.$t('AccountStorageSettings.Notice')
      if (this.activeMenu === 'SSHCA') return this.$t('SSHCAForm.Notice')
      return ''
    }
  },
  data() {
    return {
      activeMenu: 'Ticket',
      submenu: [
        {
          title: this.$t('TicketSettings.Title'),
          name: 'Ticket',
          contentCentered: false,
          hidden: !this.$store.getters.hasValidLicense || !this.$hasPerm('settings.change_ticket')
        },
        {
          title: this.$t('JobCenter'),
          name: 'Ops',
          contentCentered: false,
          hidden: !this.$hasPerm('settings.change_ops')
        },
        {
          title: this.$t('AccountStorage'),
          name: 'Vault',
          hidden: !this.$store.getters.hasValidLicense || !this.$hasPerm('settings.change_vault')
        },
        {
          title: this.$t('OpenBaoSSHCA'),
          name: 'SSHCA',
          hidden: !this.$hasPerm('settings.change_vault')
        },
        {
          title: this.$t('VirtualApps'),
          name: 'VirtualApp',
          hidden:
            !this.$hasPerm('settings.change_virtualapp') || !this.$store.getters.hasValidLicense
        }
      ]
    }
  }
}
</script>
