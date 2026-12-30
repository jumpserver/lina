import i18n from '@/i18n/i18n'
import { redirectLegacyFeatureSettings } from './settings/legacy-feature'
import { redirectLegacyAppletSettings } from './settings/legacy-applets'

/**
 * admin and user routes
 * the routes that need to be dynamically loaded based on admin or user roles
 */
export default [
  {
    // The exact appearance route takes precedence when permission and license checks pass.
    path: '/settings/:appearance(interface)',
    name: 'InterfaceForbidden',
    component: () => import('@/views/403'),
    hidden: true
  },
  {
    // Former Feature tabs remain reachable when permission filtering removes Feature itself.
    path: '/settings/:legacyFeature(features)',
    name: 'LegacyFeatureSettings',
    component: () => import('@/views/403'),
    beforeEnter: (to) => redirectLegacyFeatureSettings(to) || { name: 'Forbidden', replace: true },
    hidden: true
  },
  {
    // A virtual application viewer need not have access to the remote application lists.
    path: '/settings/:legacyApplets(applets)',
    name: 'LegacyAppletSettings',
    component: () => import('@/views/403'),
    beforeEnter: (to) => redirectLegacyAppletSettings(to) || { name: 'Forbidden', replace: true },
    hidden: true
  },
  {
    path: '/ops/task/logs/',
    component: () => import('@/views/settings/Task/TaskLogWindow.vue'),
    name: 'TaskLogWindow',
    hidden: true,
    meta: {
      title: i18n.t('CeleryTaskLog'),
      permissions: []
    }
  },
  {
    path: '/ops/celery/task/:id/log/',
    component: () => import('@/views/settings/Task/CeleryTaskLog'),
    name: 'CeleryTaskLog',
    hidden: true,
    meta: {
      title: i18n.t('CeleryTaskLog'),
      permissions: []
    }
  },
  {
    path: '/ops/ansible/task/:id/log/',
    component: () => import('@/views/settings/Task/CeleryTaskLog'),
    name: 'AnsibleTaskLog',
    hidden: true,
    meta: {
      title: i18n.t('CeleryTaskLog'),
      permissions: []
    }
  },
  {
    path: '/ops/task/task/:id/log/',
    component: () => import('@/views/settings/Task/CeleryTaskLog'),
    name: 'TaskLog',
    hidden: true,
    meta: {
      title: i18n.t('CeleryTaskLog'),
      permissions: []
    }
  },
  {
    path: '/chat/chat-ai/',
    component: () => import('@/views/chat/ChatAi'),
    name: 'ChatAi',
    hidden: true,
    meta: {
      title: i18n.t('ChatAI'),
      permissions: ['chat_ai.use_chatai']
    }
  },
  {
    path: '/terminal/sessions/:id',
    name: 'OldSessionDetail',
    meta: {
      permissions: ['terminal.view_session']
    },
    hidden: true,
    beforeEnter: (to) => {
      return { name: 'SessionDetail', params: to.params, query: to.query }
    }
  },
  {
    path: '/terminal/components/loki/tail/',
    component: () => import('@/views/settings/Terminal/ComponentLogTail/ComponentLogTail.vue'),
    name: 'ComponentLogTail',
    meta: {
      title: i18n.t('ComponentLogs.Live')
    },
    hidden: true
  }
]
