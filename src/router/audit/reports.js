import i18n from '@/i18n/i18n'
import users from '../reports/users'
import assets from '../reports/assets'
import accounts from '../reports/accounts'
import { hasPermission } from '@/utils/jms/permission'
import { anyAuditReportPermission, reportPermissions } from '@/views/reports/center/permissions'

const reportMeta = (title) => ({
  title,
  permissions: ['rbac.view_audit', anyAuditReportPermission],
  licenseRequired: true
})

const legacyGroups = { users, assets, accounts }

const reports = [
  ['audit', i18n.t('ComprehensiveAuditReport'), i18n.t('ComprehensiveAuditReportMenu'), 'file'],
  [
    'activity',
    i18n.t('OperationsActivityReport'),
    i18n.t('OperationsActivityReportMenu'),
    'session'
  ],
  ['security', i18n.t('SecurityEventReport'), i18n.t('SecurityEventReportMenu'), 'audit'],
  ['inventory', i18n.t('AssetAccountOverview'), i18n.t('AssetAccountOverviewMenu'), 'assets'],
  ['account', i18n.t('AccountOperationsReport'), i18n.t('AccountOperationsReportMenu'), 'accounts']
].map(([theme, title, menuTitle, icon]) => ({
  path: theme,
  name: `AuditReport-${theme}`,
  component: () => import('@/views/reports/center/index.vue'),
  props: { selectedTheme: theme },
  meta: { ...reportMeta(title), menuTitle, permissions: reportPermissions(theme), icon }
}))

function reportPath(theme) {
  const available = reports.filter((route) => hasPermission(route.meta.permissions))
  const report = available.find((route) => route.path === theme) || available[0]
  return '/audit/reports/' + (report?.path || 'scheduled')
}

// Keep saved legacy templates and bookmarks usable, inside the audit console.
const legacy = (group, routes) =>
  routes.map((route) => ({
    ...route,
    path: `legacy/${group}/${route.path}`,
    hidden: true,
    meta: { ...route.meta, activeMenu: '/audit/reports/audit' }
  }))

export default [
  ...reports,
  {
    path: 'scheduled',
    name: 'AuditReportScheduledDelivery',
    component: () => import('@/views/reports/center/ReportSubscriptions.vue'),
    meta: { ...reportMeta(i18n.t('ReportMail.Schedule')), icon: 'task' }
  },
  {
    path: 'overview',
    name: 'AuditReportOverview',
    hidden: true,
    redirect: (to) => {
      const { tab, theme, ...query } = to.query
      return {
        path: tab === 'ScheduledDelivery' ? '/audit/reports/scheduled' : reportPath(theme),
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
    beforeEnter(to) {
      to.meta.activeMenu = reportPath(to.query.theme)
    },
    meta: reportMeta(i18n.t('AuditReportConfigure'))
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
      activeMenu: '/audit/reports/audit'
    }
  })),
  ...['users', 'assets', 'accounts'].map((group) => ({
    path: group,
    redirect: (to) => ({ path: `/audit/reports/legacy/${group}`, query: to.query }),
    hidden: true,
    meta: { permissions: [] }
  }))
]
