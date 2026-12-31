<template>
  <TabPage v-model:active-menu="activeMenu" :submenu="tab.submenu" />
</template>

<script>
import TabPage from '@/layout/components/TabPage'

function integrationTabs({ $t, $hasPerm }) {
  return [
    {
      name: 'application',
      title: $t('PamTabs.Applications'),
      helpTip: $t('IntegrationApplicationsHelp'),
      hidden: !$hasPerm('accounts.view_integrationapplication'),
      component: () => import('@/views/accounts/Integration/ApplicationList.vue')
    },
    {
      name: 'rotations',
      title: $t('AlternatingAccountRotation'),
      helpTip: $t('AlternatingAccountRotationHelp'),
      hidden: !$hasPerm('accounts.view_applicationcredential'),
      component: () => import('@/views/accounts/Integration/RotationList.vue')
    },
    {
      name: 'records',
      title: $t('ApplicationCallLogs'),
      hidden: !$hasPerm('audits.view_integrationapplicationlog'),
      component: () => import('@/views/accounts/Integration/components/ApplicationCallLog.vue')
    },
    {
      name: 'events',
      title: $t('ApplicationEventLogs'),
      hidden: !$hasPerm('audits.view_integrationapplicationlog'),
      component: () => import('@/views/accounts/Integration/components/ApplicationEventLog.vue')
    },
    {
      name: 'activities',
      title: $t('ApplicationActivityLogs'),
      hidden: !$hasPerm('audits.view_integrationapplicationlog'),
      component: () => import('@/views/accounts/Integration/components/ApplicationAudit.vue')
    },
    {
      name: 'docs',
      title: $t('PamTabs.Documentation'),
      hidden: !$hasPerm('accounts.view_integrationapplication'),
      component: () => import('@/views/accounts/Integration/SDKList.vue')
    }
  ]
}

export default {
  menuTabs: integrationTabs,
  name: 'Integration',
  components: {
    TabPage
  },
  data() {
    return {
      activeMenu: 'application',
      tab: {
        submenu: integrationTabs(this)
      }
    }
  }
}
</script>
