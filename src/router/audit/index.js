import Layout from '@/layout'
import i18n from '@/i18n/i18n'

import SessionRoutes from './sessions'
import LogRoutes from './audits'
import JobRoutes from './jobs'
import ReportsRoutes from './reports'
import TicketRoutes from './tickets'
import empty from '@/layout/empty'
import store from '@/store'
import { hasPermission } from '@/utils/jms/permission'
import { auditReportPermissions, reportPermissions } from '@/views/reports/center/permissions'
import { getFirstAccessibleChildPath } from '@/utils/vue'

export default {
  path: '/audit/',
  name: 'audit',
  component: Layout,
  redirect: '/audit/dashboard',
  meta: {
    title: i18n.t('Audits'),
    icon: 'nav-audit',
    showNavSwitcher: () => {
      return store.getters.auditOrgs.length > 0
    },
    permissions: [],
    view: 'audit'
  },
  children: [
    {
      path: '/audit/dashboard',
      component: () => import('@/views/dashboard/Audit/index'),
      name: 'AuditDashboard',
      meta: {
        icon: 'nav-dashboard-audit',
        title: i18n.t('Dashboard'),
        permissions: []
      }
    },
    {
      path: '/audit/user-credentials',
      component: () => import('@/views/audits/UserCredential/index.vue'),
      name: 'UserCredentials',
      meta: {
        icon: 'nav-key',
        title: i18n.t('UserCredentials'),
        permissions: ['rbac.view_usercredential']
      }
    },
    {
      path: '/audit/sessions',
      component: empty,
      name: 'AuditSessions',
      redirect: '/audit/sessions/sessions',
      meta: {
        title: i18n.t('SessionsAudit'),
        icon: 'nav-link',
        permissions: []
      },
      children: SessionRoutes
    },
    {
      path: '/audit/audits',
      component: empty,
      redirect: () => getFirstAccessibleChildPath('/audit/audits') || '/404',
      name: 'Audits',
      meta: {
        title: i18n.t('LogsAudit'),
        icon: 'nav-log',
        permissions: []
      },
      children: LogRoutes
    },
    {
      path: '/audit/jobs',
      component: empty,
      redirect: () => getFirstAccessibleChildPath('/audit/jobs') || '/404',
      name: 'AuditsJobs',
      meta: {
        title: i18n.t('JobsAudit'),
        icon: 'nav-tasks',
        permissions: ['audits.view_joblog']
      },
      children: JobRoutes
    },
    {
      path: '/audit/tickets',
      component: empty,
      redirect: () => getFirstAccessibleChildPath('/audit/tickets') || '/404',
      name: 'TicketRoutes',
      meta: {
        title: i18n.t('TicketsAudit'),
        icon: 'nav-ticket',
        permissions: ['audits.view_ticketaudit']
      },
      children: TicketRoutes
    },
    {
      path: '/audit/reports',
      alwaysShow: true,
      hidden: () =>
        !Object.keys(auditReportPermissions).some((key) => hasPermission(reportPermissions(key))),
      component: empty,
      redirect: '/audit/reports/center',
      name: 'AuditsReports',
      meta: {
        title: i18n.t('AuditReportCenter'),
        icon: 'nav-report',
        permissions: ['rbac.view_audit'],
        licenseRequired: true
      },
      children: ReportsRoutes
    }
  ]
}
