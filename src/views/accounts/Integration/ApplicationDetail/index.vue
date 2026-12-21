<template>
  <GenericDetailPage
    v-bind="config"
    :has-activity="false"
    v-model:active-menu="config.activeMenu"
    v-model:object="object"
    :heading="heading"
  >
    <keep-alive>
      <component :is="config.activeMenu" :object="object" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { buildApplicationHeading } from '@/views/accounts/heading'
import { GenericDetailPage } from '@/layout/components'
import IntegrationApplicationAccount from '../components/AccountList.vue'
import IntegrationApplicationInfo from './ServiceInfo.vue'
import ApplicationAudit from '../components/ApplicationAudit.vue'
import ApplicationCallLog from '../components/ApplicationCallLog.vue'
import ApplicationConnections from './ApplicationConnections.vue'
import ApplicationEventProcessing from './ApplicationEventProcessing.vue'
import ApplicationEventLog from '../components/ApplicationEventLog.vue'

export default {
  components: {
    GenericDetailPage,
    IntegrationApplicationInfo,
    IntegrationApplicationAccount,
    ApplicationAudit,
    ApplicationCallLog,
    ApplicationConnections,
    ApplicationEventProcessing,
    ApplicationEventLog
  },
  computed: {
    heading() {
      return buildApplicationHeading(this, this.object)
    }
  },
  data() {
    return {
      object: {},
      config: {
        titlePrefix: this.$t('ApplicationDetail'),
        activeMenu:
          this.$route.query.access === '1'
            ? 'ApplicationConnections'
            : 'IntegrationApplicationInfo',
        url: '/api/v1/accounts/integration-applications',
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'IntegrationApplicationInfo',
            hidden: () => !this.$hasPerm('accounts.view_integrationapplication')
          },
          {
            title: this.$t('Accounts'),
            name: 'IntegrationApplicationAccount',
            hidden: () => !this.$hasPerm('accounts.view_integrationapplication')
          },
          {
            title: this.$t('AccessAndConnections'),
            name: 'ApplicationConnections',
            hidden: () => !this.$hasPerm('accounts.view_credentialclientinstance')
          },
          {
            title: this.$t('ApplicationEventProcessing'),
            name: 'ApplicationEventProcessing',
            hidden: () => !this.$hasPerm('accounts.view_integrationapplication')
          },
          {
            title: this.$t('ApplicationCallLogs'),
            name: 'ApplicationCallLog',
            hidden: () => !this.$hasPerm('audits.view_integrationapplicationlog')
          },
          {
            title: this.$t('ApplicationEventLogs'),
            name: 'ApplicationEventLog',
            hidden: () => !this.$hasPerm('audits.view_integrationapplicationlog')
          },
          {
            title: this.$t('ApplicationActivityLogs'),
            name: 'ApplicationAudit',
            hidden: () => !this.$hasPerm('audits.view_integrationapplicationlog')
          }
        ]
      }
    }
  },
  watch: {
    '$route.query.access'(value) {
      if (value === '1') this.config.activeMenu = 'ApplicationConnections'
    }
  }
}
</script>
