import empty from '@/layout/empty.vue'
import i18n from '@/i18n/i18n'

export default [
  {
    path: 'sessions',
    name: 'AccountSession',
    component: empty,
    meta: {
      app: 'terminal',
      name: 'BaseAccountSession',
      icon: 'nav-monitor-terminal',
      resource: 'session',
      permissions: []
    },
    children: [
      {
        path: '',
        component: () => import('@/views/sessions/SessionList/index.vue'),
        name: 'AccountSessionList',
        meta: {
          title: i18n.t('AccountSessions'),
          sidebarTabs: 'top',
          permissions: ['accounts.view_accountsession']
        }
      }
    ]
  },
  {
    path: 'activity',
    name: 'AccountActivity',
    component: empty,
    meta: {
      app: 'accounts',
      name: 'BaseAccountActivity',
      icon: 'nav-activity',
      resource: 'operate-logs',
      permissions: []
    },
    children: [
      {
        path: '',
        component: () => import('@/views/accounts/AccountActivity/AccountActivityList.vue'),
        name: 'AccountActivityList',
        meta: {
          title: i18n.t('AccountActivities'),
          permissions: ['accounts.view_accountactivity', 'audits.view_operatelog']
        }
      }
    ]
  }
]
