import i18n from '@/i18n/i18n'
import users from '../reports/users'
import assets from '../reports/assets'
import accounts from '../reports/accounts'
import { anyAuditReportPermission } from '@/views/reports/center/permissions'

const reportMeta = (title) => ({
  title,
  permissions: ['rbac.view_audit', anyAuditReportPermission],
  licenseRequired: true
})

const legacyGroups = { users, assets, accounts }

const center = '/audit/reports/center'

// Keep saved legacy templates and bookmarks usable, inside the audit console.
const legacy = (group, routes) =>
  routes.map((route) => ({
    ...route,
    path: `legacy/${group}/${route.path}`,
    hidden: true,
    meta: { ...route.meta, activeMenu: center }
  }))

export default [
  {
    path: 'center',
    name: 'AuditReportCenter',
    component: () => import('@/views/reports/center/index.vue'),
    props: ({ query }) => ({
      requestedTheme: typeof query.theme === 'string' ? query.theme : '',
      requestedSection: typeof query.section === 'string' ? query.section : ''
    }),
    meta: {
      ...reportMeta(i18n.t('AuditReportCenter')),
      menuTitle: i18n.t('AuditReportOverviewMenu'),
      icon: 'nav-report',
      cacheIgnoreQueryKeys: ['theme', 'section']
    }
  },
  ...[
    ['audit', i18n.t('ComprehensiveAuditReport')],
    ['activity', i18n.t('OperationsActivityReport')],
    ['security', i18n.t('SecurityEventReport')],
    ['inventory', i18n.t('AssetAccountOverview')],
    ['account', i18n.t('AccountOperationsReport')]
  ].map(([theme, title]) => ({
    path: theme,
    name: `AuditReport-${theme}`,
    hidden: true,
    redirect: (to) => ({ path: center, query: { ...to.query, theme } }),
    meta: { title, permissions: [] }
  })),
  {
    path: 'scheduled',
    name: 'AuditReportScheduledDelivery',
    component: () => import('@/views/reports/center/ReportSubscriptions.vue'),
    meta: { ...reportMeta(i18n.t('ReportMail.Schedule')), icon: 'nav-calendar' }
  },
  {
    path: 'overview',
    name: 'AuditReportOverview',
    hidden: true,
    redirect: (to) => {
      const { tab, ...query } = to.query
      return {
        path: tab === 'ScheduledDelivery' ? '/audit/reports/scheduled' : center,
        query
      }
    },
    meta: { permissions: [] }
  },
  {
    path: 'templates',
    redirect: '/audit/reports/overview',
    hidden: true,
    meta: { permissions: [] }
  },
  {
    path: 'editor',
    name: 'AuditReportEditor',
    component: () => import('@/views/reports/center/Editor.vue'),
    hidden: true,
    meta: { ...reportMeta(i18n.t('AuditReportConfigure')), activeMenu: center }
  },
  ...legacy('users', users),
  ...legacy('assets', assets),
  ...legacy('accounts', accounts),
  ...['users', 'assets', 'accounts'].map((group) => ({
    path: `legacy/${group}`,
    name: `LegacyReportTemplates-${group}`,
    component: () => import(`@/views/reports/${group}/index.vue`),
    props: { nav: false },
    hidden: true,
    meta: {
      ...reportMeta(i18n.t('AuditReportLegacyTemplates')),
      permissions: [
        'rbac.view_audit',
        legacyGroups[group].flatMap((route) => route.meta.permissions).join(' | ')
      ],
      activeMenu: center
    }
  })),
  ...['users', 'assets', 'accounts'].map((group) => ({
    path: group,
    redirect: (to) => ({ path: `/audit/reports/legacy/${group}`, query: to.query }),
    hidden: true,
    meta: { permissions: [] }
  }))
]
