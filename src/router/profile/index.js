import Layout from '@/layout'
import i18n from '@/i18n/i18n'
import empty from '@/layout/empty.vue'

export default {
  path: '/profile',
  redirect: '/profile/index',
  component: Layout,
  meta: {
    title: i18n.t('PersonalSettings'),
    icon: 'nav-setting',
    view: 'profile',
    type: 'view',
    showNavSwitcher: false,
    showOrganization: false,
    permissions: []
  },
  children: [
    {
      path: '/profile/index',
      name: 'Profile',
      component: () => import('@/views/profile/index'),
      meta: {
        title: i18n.t('YourProfile'),
        icon: 'nav-setting',
        permissions: []
      }
    },
    {
      path: '/profile/password-and-ssh-key',
      component: empty,
      meta: {
        icon: 'nav-user-login'
      },
      children: [
        {
          path: '',
          component: () => import('@/views/profile/PasswordAndSSHKey/index'),
          name: 'SSHKeyList',
          meta: { title: i18n.t('PasswordAndSSHKey'), permissions: [] }
        },
        {
          path: 'create',
          component: () =>
            import('@/views/profile/PasswordAndSSHKey/SSHKey/SSHKeyCreateUpdate.vue'),
          name: 'SSHKeyCreate',
          hidden: true,
          meta: {
            title: i18n.t('SSHKey'),
            permissions: ['authentication.add_sshkey']
          }
        },
        {
          path: ':id/update',
          component: () =>
            import('@/views/profile/PasswordAndSSHKey/SSHKey/SSHKeyCreateUpdate.vue'),
          name: 'SSHKeyUpdate',
          hidden: true,
          meta: {
            title: i18n.t('SSHKey'),
            permissions: ['authentication.change_sshkey']
          }
        }
      ]
    },
    {
      path: '/profile/security',
      name: 'ProfileSecurity',
      component: () => import('@/views/profile/Security/index.vue'),
      meta: { title: i18n.t('PersonalSecurity.Title'), icon: 'nav-shield', permissions: [] }
    },
    {
      path: '/profile/passkeys',
      name: 'Passkey',
      component: () => import('@/views/profile/PassKey'),
      meta: {
        title: 'Passkeys',
        icon: 'nav-passkey',
        hidden: ({ settings }) => !settings['AUTH_PASSKEY'],
        permissions: ['authentication.view_passkey'],
        activeMenu: '/profile/passkeys'
      }
    },
    {
      path: '/profile/access-keys',
      component: empty,
      meta: {
        icon: 'nav-key'
      },
      redirect: '',
      children: [
        {
          path: '',
          component: () => import('@/views/profile/AccessKey/index'),
          name: 'AccessKey',
          meta: { title: i18n.t('AccessKey'), permissions: ['authentication.view_accesskey'] }
        },
        {
          path: ':id/update',
          component: () => import('@/views/profile/AccessKey/CreateUpdate'),
          name: 'AccessKeyCreateUpdate',
          hidden: true,
          meta: {
            title: i18n.t('AccessKey'),
            permissions: ['authentication.change_accesskey'],
            activeMenu: '/profile/access-keys'
          }
        }
      ]
    },
    {
      path: '/profile/temp-token',
      component: () => import('@/views/profile/TempToken'),
      name: 'TempToken',
      meta: {
        title: i18n.t('TempToken'),
        icon: 'nav-clock',
        hidden: ({ settings }) => !settings['AUTH_TEMP_TOKEN'],
        permissions: ['authentication.view_temptoken'],
        activeMenu: '/profile/temp-token'
      }
    },
    {
      path: '/profile/connection-token',
      component: () => import('@/views/profile/ConnectionToken'),
      name: 'ConnectionToken',
      meta: {
        title: i18n.t('ConnectionToken'),
        icon: 'nav-connection-token',
        permissions: ['authentication.view_connectiontoken']
      }
    },
    {
      path: '/profile/access-token',
      component: () => import('@/views/profile/AccessToken'),
      name: 'AccessToken',
      meta: {
        title: i18n.t('AccessToken'),
        icon: 'nav-token',
        permissions: ['oauth2_provider.view_accesstoken']
      }
    },
    {
      path: '/profile/mcp',
      name: 'ProfileMCP',
      component: () => import('@/views/profile/MCP/index.vue'),
      meta: {
        title: i18n.t('AgentMCP'),
        sidebarTabs: 'top',
        icon: 'nav-agent',
        permissions: []
      }
    },
    {
      path: '/profile/preferences',
      name: 'Preferences',
      component: () => import('@/views/profile/Preferences/index'),
      meta: {
        title: i18n.t('Preferences'),
        icon: 'nav-sliders',
        permissions: []
      }
    },
    {
      path: '/profile/improvement',
      component: () => import('@/views/profile/Improvement'),
      name: 'Improvement',
      hidden: true,
      meta: { title: i18n.t('PersonalInformationImprovement'), permissions: [] }
    }
  ]
}
