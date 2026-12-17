import i18n from '@/i18n/i18n'
import empty from '@/layout/empty'

export default [
  {
    path: 'login-logs',
    name: 'LoginLog',
    component: empty,
    redirect: {
      name: 'LoginLogList'
    },
    meta: {
      title: i18n.t('BaseLoginLog'),
      icon: 'nav-user-login',
      permissions: ['audits.view_userloginlog']
    },
    children: [
      {
        path: '',
        name: 'LoginLogList',
        component: () => import('@/views/audits/LoginLog/LoginLogList'),
        meta: {
          title: i18n.t('LoginLog'),
          permissions: ['audits.view_userloginlog']
        }
      },
      {
        path: ':id',
        name: 'LoginLogDetail',
        component: () => import('@/views/audits/LoginLog/LoginLogDetail/index'),
        hidden: true,
        meta: {
          title: i18n.t('LoginLog'),
          permissions: ['audits.view_userloginlog']
        }
      }
    ]
  },
  {
    path: 'password-change-log',
    name: 'PasswordChangeLog',
    component: () => import('@/views/audits/PasswordChangeLogList'),
    meta: {
      title: i18n.t('UserPasswordChangeLog'),
      menuTitle: i18n.t('PasswordChangeLog'),
      icon: 'nav-lock-clock',
      permissions: ['audits.view_passwordchangelog']
    }
  },
  {
    path: 'operate-logs',
    name: '',
    redirect: {
      name: 'OperateLogList'
    },
    component: empty,
    meta: {
      title: i18n.t('BaseOperateLog'),
      icon: 'nav-log',
      permissions: ['audits.view_operatelog']
    },
    children: [
      {
        path: '',
        name: 'OperateLogList',
        component: () => import('@/views/audits/OperateLog/OperateLogList'),
        meta: {
          title: i18n.t('OperateLog'),
          permissions: ['audits.view_operatelog']
        }
      },
      {
        path: ':id',
        name: 'OperateLogDetail',
        component: () => import('@/views/audits/OperateLog/OperateLogDetail/index'),
        hidden: true,
        meta: {
          title: i18n.t('OperateLog'),
          permissions: ['audits.view_operatelog']
        }
      }
    ]
  },
  {
    path: 'ai-conversations',
    name: 'ChatAIConversationAudit',
    component: () => import('@/views/audits/ChatAIConversationAudit/index.vue'),
    meta: {
      title: i18n.t('ChatAIConversationAudit'),
      menuTitle: i18n.t('ChatAI'),
      icon: 'nav-agent',
      permissions: ['chat_ai.view_auditconversation']
    }
  },
  {
    path: 'ai-conversations/:id',
    name: 'ChatAIConversationAuditDetail',
    component: () => import('@/views/audits/ChatAIConversationAudit/index.vue'),
    hidden: true,
    meta: {
      title: i18n.t('ChatAIConversationAudit'),
      activeMenu: '/audit/audits/ai-conversations',
      permissions: ['chat_ai.view_auditconversation']
    }
  }
]
