import Layout from '@/layout'
import i18n from '@/i18n/i18n'

import empty from '@/layout/empty'
import automations from './automations'
import integrations from './integrations'
import security from './security'
import activity from './activity'
import store from '@/store'
import { getFirstAccessibleChildPath } from '@/utils/vue'

export default {
  path: '/pam/',
  component: Layout,
  name: 'pam',
  redirect: '/pam/dashboard',
  meta: {
    title: i18n.t('PAM'),
    icon: 'pam',
    view: 'pam',
    type: 'view',
    showNavSwitcher: () => {
      return store.getters.pamOrgs.length > 0
    },
    permissions: []
  },
  children: [
    {
      path: '/pam/dashboard',
      component: () => import('@/views/dashboard/Pam/index'),
      name: 'PamDashboard',
      meta: {
        icon: 'dashboard',
        title: i18n.t('Dashboard'),
        permissions: []
      }
    },
    {
      path: '/pam/accounts',
      name: 'PamAccounts',
      component: () => import('@/views/accounts/PAM/index.vue'),
      meta: {
        title: i18n.t('AccountList'),
        icon: 'accounts',
        permissions: ['accounts.view_account']
      }
    },
    {
      path: '/pam/automations',
      name: 'AccountAutomation',
      component: empty,
      redirect: () => getFirstAccessibleChildPath('/pam/automations') || '/404',
      meta: {
        title: i18n.tc('Automation'),
        icon: 'accounts',
        permissions: []
      },
      children: automations
    },
    {
      path: '/pam/security',
      name: 'AccountSecurity',
      component: empty,
      redirect: () => getFirstAccessibleChildPath('/pam/security') || '/404',
      meta: {
        title: i18n.t('Security'),
        icon: 'accounts',
        permissions: []
      },
      children: security
    },
    {
      path: '/pam/integrations',
      name: 'Integrations',
      component: empty,
      redirect: () => getFirstAccessibleChildPath('/pam/integrations') || '/404',
      meta: {
        title: i18n.t('Integration'),
        icon: 'accounts',
        permissions: []
      },
      children: integrations
    },
    {
      path: '/pam/activity',
      name: 'AccountActivityMenu',
      component: empty,
      redirect: () => getFirstAccessibleChildPath('/pam/activity') || '/404',
      meta: {
        title: i18n.t('Activity'),
        icon: 'accounts',
        permissions: []
      },
      children: activity
    }
  ]
}
