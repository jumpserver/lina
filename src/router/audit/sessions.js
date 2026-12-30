import i18n from '@/i18n/i18n'
import empty from '@/layout/empty'
import { agentAuditRoute } from '@/views/audits/AgentAudit/routes'

export default [
  ...['sessions', 'actions'].map((kind) => {
    const resource = kind === 'sessions' ? 'AgentSession' : 'AgentAction'
    const title = kind === 'sessions' ? 'AgentSessions' : 'AgentActions'
    return {
      path: `agent-${kind}`,
      component: empty,
      hidden: true,
      redirect: { name: `${resource}List` },
      meta: {
        title: i18n.t(title),
        app: 'terminal',
        resource: resource.toLowerCase(),
        icon: 'nav-agent',
        permissions: [`terminal.view_${resource.toLowerCase()}`]
      },
      children: [
        {
          path: '',
          name: `${resource}List`,
          redirect: (to) => ({
            ...agentAuditRoute(kind),
            query: { ...to.query, ...agentAuditRoute(kind).query }
          }),
          meta: { title: i18n.t(title), permissions: [`terminal.view_${resource.toLowerCase()}`] }
        },
        {
          path: ':id',
          name: `${resource}Detail`,
          component: () => import('@/views/audits/AgentAudit/index.vue'),
          props: { kind },
          hidden: true,
          meta: {
            title: i18n.t(title),
            permissions: [`terminal.view_${resource.toLowerCase()}`],
            activeMenu: kind === 'sessions' ? '/audit/sessions/sessions' : '/audit/sessions/command'
          }
        }
      ]
    }
  }),
  {
    path: 'sessions',
    redirect: {
      name: 'SessionList'
    },
    component: empty,
    meta: {
      title: i18n.t('SessionRecords'),
      app: 'terminal',
      resource: 'session',
      expanded: true,
      icon: 'nav-monitor-terminal',
      permissions: ['terminal.view_session | terminal.view_agentsession']
    },
    children: [
      {
        path: '',
        name: 'SessionList',
        component: () => import('@/views/audits/SessionRecords.vue'),
        meta: {
          title: i18n.t('SessionRecords'),
          sidebarTabs: 'top',
          permissions: ['terminal.view_session | terminal.view_agentsession']
        }
      },
      {
        path: ':id',
        name: 'SessionDetail',
        component: () => import('@/views/sessions/SessionDetail'),
        hidden: true,
        meta: { title: i18n.t('SessionDetail'), permissions: ['terminal.view_session'] }
      }
    ]
  },
  {
    path: 'command',
    name: 'CommandList',
    component: () => import('@/views/audits/CommandRecords.vue'),
    meta: {
      title: i18n.t('CommandRecords'),
      sidebarTabs: 'top',
      icon: 'nav-terminal',
      permissions: ['terminal.view_command | terminal.view_agentaction']
    }
  },
  {
    path: 'ftp',
    name: 'FtpLog',
    component: () => import('@/views/audits/FileTransferRecords.vue'),
    meta: {
      title: i18n.t('FileTransfer'),
      sidebarTabs: 'top',
      icon: 'nav-transfer',
      permissions: ['audits.view_ftplog']
    }
  },
  {
    path: '/audit/online-user-session',
    component: () => import('@/views/sessions/OnlineSession/OnlineSessionList'),
    name: 'OnlineSession',
    meta: {
      icon: 'nav-online-user',
      title: i18n.t('OnlineSession'),
      permissions: ['audits.view_usersession']
    }
  }
]
