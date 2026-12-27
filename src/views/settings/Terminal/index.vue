<template>
  <TabPage v-model:active-menu="activeMenu" :submenu="submenu">
    <keep-alive>
      <component :is="activeMenu" />
    </keep-alive>
  </TabPage>
</template>

<script>
import TabPage from '@/layout/components/TabPage'
import Basic from './Base'
import LunaSetting from './Luna'
import TerminalList from './Component/TerminalList'
import Monitor from './Monitor'
import EndpointList from './Endpoint/EndpointList'
import EndpointRuleList from './EndpointRule/EndpointRuleList'
import ComponentLog from '@/views/settings/Terminal/ComponentLog/ComponentLog.vue'

export default {
  components: {
    TabPage,
    Basic,
    LunaSetting,
    Monitor,
    TerminalList,
    EndpointList,
    EndpointRuleList,
    ComponentLog
  },
  data() {
    return {
      loading: true,
      activeMenu: 'Basic',
      submenu: [
        {
          title: this.$t('TerminalSettings.Title'),
          name: 'Basic'
        },
        {
          title: this.$t('WebTerminal'),
          name: 'LunaSetting'
        },
        {
          title: this.$t('Components'),
          name: 'TerminalList',
          contentCentered: false,
          hidden: () => !this.$hasPerm('terminal.view_terminal')
        },
        {
          title: this.$t('ComponentMonitor'),
          name: 'Monitor',
          hidden: () => {
            return !(this.$hasPerm('terminal.view_status') && this.$store.getters.hasValidLicense)
          }
        },
        {
          title: this.$t('Endpoints'),
          name: 'EndpointList',
          helpTip: this.$t('EndpointListHelpMessage'),
          contentCentered: false,
          hidden: () => {
            return !this.$hasPerm('terminal.view_endpoint')
          }
        },
        {
          title: this.$t('EndpointRules'),
          name: 'EndpointRuleList',
          helpTip: this.$t('EndpointRuleListHelpMessage'),
          contentCentered: false,
          hidden: () => {
            return !this.$hasPerm('terminal.view_endpointrule')
          }
        },
        {
          title: this.$t('ComponentLogs.Title'),
          name: 'ComponentLog',
          helpTip: this.$t('ComponentLogs.Help'),
          contentCentered: false,
          hidden: () => {
            const { publicSettings, currentUserIsSuperAdmin } = this.$store.getters
            return !publicSettings.LOKI_LOG_ENABLED || !currentUserIsSuperAdmin
          }
        }
      ]
    }
  },
  computed: {
    componentData() {
      return {}
    }
  }
}
</script>

<style scoped></style>
