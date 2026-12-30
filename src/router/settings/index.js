import i18n from '@/i18n/i18n'
import empty from '@/layout/empty'
import store from '@/store'
import { hasJumpGate } from '@/utils/jumpgate'
import { openJDMC } from '@/utils/jdmc'
import { getFirstAccessibleChildPath } from '@/utils/vue'
import { redirectLegacyFeatureSettings } from './legacy-feature'
import { redirectLegacyAppletSettings } from './legacy-applets'
import { hasPermission } from '@/utils/jms/permission'

const Setting = () => import('@/views/settings/index')
const globalSubmenu = () => import('@/layout/globalOrg.vue')
const virtualAppPermissions = [
  'settings.change_virtualapp | terminal.view_virtualapp | terminal.view_appprovider'
]

function requireVirtualApps() {
  if (!store.getters.publicSettings.VIRTUAL_APP_ENABLED) {
    return { name: 'VirtualApps', query: { tab: 'Basic' }, replace: true }
  }
}

function redirectAfterExternalAction(from, next) {
  if (from?.name) {
    next(false)
    return
  }
  next('/settings/basic')
}

export default {
  path: '/settings',
  component: Setting,
  // redirect: '/settings/basic',
  beforeEnter: (to, _from, next) => {
    if (to.path !== '/settings') {
      next()
      return
    }
    const redirectPath = getFirstAccessibleChildPath('/settings')
    next(redirectPath || '/404')
  },
  name: 'SystemSetting',
  meta: {
    title: i18n.t('Settings'),
    icon: 'nav-setting',
    view: 'settings',
    type: 'view',
    showNavSwitcher: false,
    showOrganization: false,
    permissions: ['settings.view_setting']
  },
  children: [
    {
      path: '/settings/basic',
      name: 'Basic',
      component: () => import('@/views/settings/Basic'),
      meta: {
        title: i18n.t('BasicSettings'),
        icon: 'nav-sliders',
        disableGoBack: true,
        permissions: ['settings.change_basic']
      }
    },
    {
      path: '/settings/orgs',
      component: empty,
      redirect: '',
      meta: {
        app: 'orgs',
        resource: 'organization',
        permissions: ['orgs.view_organization'],
        licenseRequired: true
      },
      children: [
        {
          path: '',
          component: () => import('@/views/settings/Org/OrganizationList'),
          name: 'OrganizationList',
          meta: {
            title: i18n.t('OrganizationList'),
            icon: 'nav-network',
            permissions: ['orgs.view_organization']
          }
        },
        {
          path: 'create',
          component: () => import('@/views/settings/Org/OrganizationCreateUpdate'),
          name: 'OrganizationCreate',
          hidden: true,
          meta: {
            title: i18n.t('OrganizationCreate'),
            action: 'create',
            permissions: ['orgs.add_organization'],
            activeMenu: '/settings/orgs'
          }
        },
        {
          path: ':id/update',
          component: () => import('@/views/settings/Org/OrganizationCreateUpdate'),
          name: 'OrganizationUpdate',
          hidden: true,
          meta: {
            title: i18n.t('OrganizationUpdate'),
            action: 'update',
            permissions: ['orgs.change_organization'],
            activeMenu: '/settings/orgs'
          }
        },
        {
          path: ':id',
          component: () => import('@/views/settings/Org/OrganizationDetail/index'),
          name: 'OrganizationDetail',
          hidden: true,
          meta: {
            title: i18n.t('OrganizationDetail'),
            permissions: ['orgs.view_organization']
          }
        }
      ]
    },
    {
      path: '/settings/roles',
      component: globalSubmenu,
      redirect: '',
      meta: {
        permissions: ['rbac.view_orgrole | rbac.view_systemrole'],
        app: 'rbac',
        disableOrgsChange: true,
        licenseRequired: true,
        icon: 'nav-user-group'
      },
      children: [
        {
          path: '',
          component: () => import('@/views/users/Role/RoleList/index'),
          name: 'RoleList',
          meta: {
            title: i18n.t('RoleList'),
            sidebarTabs: 'top',
            app: 'rbac',
            cacheByPreviousOrgOnAutoEnter: true,
            permissions: ['rbac.view_orgrole | rbac.view_systemrole']
          }
        },
        {
          path: 'create',
          component: () => import('@/views/users/Role/RoleCreateUpdate'),
          name: 'RoleCreate',
          hidden: true,
          meta: {
            title: i18n.t('RoleCreate'),
            permissions: [],
            app: 'rbac',
            resource: 'role'
          }
        },
        {
          path: ':id/update',
          component: () => import('@/views/users/Role/RoleCreateUpdate'),
          name: 'RoleUpdate',
          hidden: true,
          meta: {
            title: i18n.t('RoleUpdate'),
            app: 'rbac',
            permissions: []
          }
        },
        {
          path: ':id',
          component: () => import('@/views/users/Role/RoleDetail/index'),
          name: 'RoleDetail',
          hidden: true,
          meta: {
            title: i18n.t('RoleDetail'),
            app: 'rbac',
            resource: 'role',
            permissions: []
          }
        }
      ]
    },
    {
      path: '/settings/platforms',
      component: globalSubmenu,
      meta: {
        permissions: ['assets.view_platform'],
        resource: 'platform',
        icon: 'nav-box',
        app: 'assets',
        disableOrgsChange: true
      },
      redirect: '',
      children: [
        {
          path: '',
          name: 'PlatformList',
          component: () => import('@/views/assets/Platform/PlatformList'),
          meta: { title: i18n.t('PlatformList'), permissions: ['assets.view_platform'] }
        },
        {
          path: 'create',
          component: () => import('@/views/assets/Platform/PlatformCreateUpdate.vue'), // Parent router-view
          name: 'PlatformCreate',
          hidden: true,
          meta: { title: i18n.t('PlatformCreate') }
        },
        {
          path: ':id/update',
          component: () => import('@/views/assets/Platform/PlatformCreateUpdate.vue'), // Parent router-view
          name: 'PlatformUpdate',
          hidden: true,
          meta: { title: i18n.t('PlatformUpdate'), permissions: [] }
        },
        {
          path: ':id',
          component: () => import('@/views/assets/Platform/PlatformDetail'), // Parent router-view
          name: 'PlatformDetail',
          hidden: true,
          meta: { title: i18n.t('PlatformDetail') }
        }
      ]
    },
    {
      path: '/settings/chat-ai',
      name: 'ChatAISettings',
      component: () => import('@/views/settings/ChatAI'),
      meta: {
        title: i18n.t('ChatAI'),
        sidebarTabs: 'top',
        icon: 'nav-agent',
        disableGoBack: true,
        permissions: ['settings.change_chatai | settings.change_auth']
      }
    },
    {
      path: '/settings/notification',
      name: 'Msg',
      component: () => import('@/views/settings/Msg'),
      meta: {
        title: i18n.t('Notifications'),
        icon: 'nav-bell',
        permissions: [
          'settings.change_email | settings.change_sms | settings.change_systemmsgsubscription | settings.change_announcement | notifications.view_webhook'
        ]
      }
    },
    {
      path: '/settings/features',
      name: 'Feature',
      component: () => import('@/views/settings/Feature'),
      beforeEnter: (to) => redirectLegacyFeatureSettings(to),
      meta: {
        title: i18n.t('Features'),
        icon: 'nav-shapes',
        permissions: ['settings.change_ticket | settings.change_ops | settings.change_vault']
      }
    },
    {
      path: '/settings/auth',
      name: 'Auth',
      component: () => import('@/views/settings/Auth'),
      meta: {
        title: i18n.t('Auth'),
        sidebarTabs: 'top',
        icon: 'nav-user-check',
        permissions: ['settings.change_auth']
      }
    },
    {
      path: '/settings/storage',
      component: empty,
      redirect: {
        name: 'Storage'
      },
      meta: {
        title: i18n.t('BaseStorage'),
        app: 'terminal',
        permissions: ['terminal.view_commandstorage | terminal.view_replaystorage']
      },
      children: [
        {
          path: '',
          name: 'Storage',
          component: () => import('@/views/settings/Storage'),
          meta: {
            title: i18n.t('StorageSetting'),
            icon: 'nav-database',
            permissions: ['settings.change_terminal']
          }
        },
        {
          path: 'replay-storage/create',
          name: 'CreateReplayStorage',
          component: () => import('@/views/settings/Storage/ObjectStorageCreateUpdate.vue'),
          meta: {
            title: i18n.t('CreateReplayStorage'),
            activeMenu: '/settings/storage',
            permissions: ['terminal.add_replaystorage']
          },
          hidden: true
        },
        {
          path: 'replay-storage/:id/update',
          name: 'ReplayStorageUpdate',
          component: () => import('@/views/settings/Storage/ObjectStorageCreateUpdate.vue'),
          meta: {
            title: i18n.t('ReplayStorageUpdate'),
            activeMenu: '/settings/storage',
            permissions: ['terminal.change_replaystorage']
          },
          hidden: true
        },
        {
          path: 'command-storage/create',
          name: 'CreateCommandStorage',
          component: () => import('@/views/settings/Storage/CommandStorageCreateUpdate'),
          meta: {
            title: i18n.t('CreateCommandStorage'),
            activeMenu: '/settings/storage',
            permissions: ['terminal.add_commandstorage']
          },
          hidden: true
        },
        {
          path: 'command-storage/:id/update',
          name: 'CommandStorageUpdate',
          component: () => import('@/views/settings/Storage/CommandStorageCreateUpdate'),
          meta: {
            title: i18n.t('CommandStorageUpdate'),
            activeMenu: '/settings/storage',
            permissions: ['terminal.change_commandstorage']
          },
          hidden: true
        }
      ]
    },
    {
      path: '/settings/terminal',
      component: empty,
      redirect: {
        name: 'TerminalSetting'
      },
      meta: {
        title: i18n.t('BaseTerminal'),
        app: 'terminal',
        permissions: ['settings.change_terminal']
      },
      children: [
        {
          path: '',
          name: 'TerminalSetting',
          component: () => import('@/views/settings/Terminal'),
          meta: {
            title: i18n.t('Terminal'),
            icon: 'nav-nodes',
            permissions: ['settings.change_terminal']
          }
        },
        {
          path: ':id',
          name: 'TerminalDetail',
          component: () => import('@/views/settings/Terminal/Component/TerminalDetail'),
          meta: {
            title: i18n.t('Terminal'),
            permissions: ['terminal.view_terminal']
          },
          hidden: true
        },
        {
          path: ':id/update',
          name: 'TerminalUpdate',
          component: () => import('@/views/settings/Terminal/Component/TerminalUpdate'),
          meta: {
            title: i18n.t('Terminal'),
            permissions: ['terminal.change_terminal']
          },
          hidden: true
        },
        {
          path: 'endpoint/create',
          name: 'EndpointCreate',
          component: () => import('@/views/settings/Terminal/Endpoint/EndpointCreateUpdate'),
          meta: {
            title: i18n.t('CreateEndpoint'),
            activeMenu: '/settings/terminal',
            permissions: ['terminal.add_endpoint']
          },
          hidden: true
        },
        {
          path: 'endpoint/:id/update',
          name: 'EndpointUpdate',
          component: () => import('@/views/settings/Terminal/Endpoint/EndpointCreateUpdate'),
          meta: {
            title: i18n.t('UpdateEndpoint'),
            activeMenu: '/settings/terminal',
            permissions: ['terminal.change_endpoint']
          },
          hidden: true
        },
        {
          path: 'endpoint-rule/create',
          name: 'EndpointRuleCreate',
          component: () =>
            import('@/views/settings/Terminal/EndpointRule/EndpointRuleCreateUpdate'),
          meta: {
            title: i18n.t('CreateEndpointRule'),
            activeMenu: '/settings/terminal',
            permissions: ['terminal.add_endpointrule']
          },
          hidden: true
        },
        {
          path: 'endpoint-rule/:id/update',
          name: 'EndpointRuleUpdate',
          component: () =>
            import('@/views/settings/Terminal/EndpointRule/EndpointRuleCreateUpdate'),
          meta: {
            title: i18n.t('UpdateEndpointRule'),
            activeMenu: '/settings/terminal',
            permissions: ['terminal.change_endpointrule']
          },
          hidden: true
        }
      ]
    },
    {
      path: '/settings/applets',
      component: empty,
      redirect: {
        name: 'Applets'
      },
      meta: {
        title: i18n.t('BaseApplets'),
        app: 'terminal',
        permissions: ['terminal.view_applet | terminal.view_applethost']
      },
      children: [
        {
          path: '',
          name: 'Applets',
          component: () => import('@/views/settings/Applet'),
          beforeEnter: (to) => redirectLegacyAppletSettings(to),
          meta: {
            title: i18n.t('Applets'),
            sidebarTabs: 'top',
            icon: 'nav-grid',
            permissions: ['terminal.view_applet | terminal.view_applethost']
          }
        },
        {
          path: 'applets/:id',
          name: 'AppletDetail',
          component: () => import('@/views/settings/Applet/Applet/AppletDetail/index'),
          hidden: true,
          meta: {
            title: i18n.t('AppletDetail'),
            permissions: ['terminal.view_applet'],
            activeMenu: '/settings/applets'
          }
        },
        {
          path: 'hosts/create',
          name: 'AppletHostCreate',
          component: () => import('@/views/settings/Applet/AppletHost/AppletHostCreateUpdate'),
          hidden: true,
          meta: {
            title: i18n.t('AppletHostCreate'),
            permissions: ['terminal.add_applethost'],
            activeMenu: '/settings/applets'
          }
        },
        {
          path: 'hosts/:id',
          name: 'AppletHostDetail',
          component: () => import('@/views/settings/Applet/AppletHost/AppletHostDetail/index'),
          hidden: true,
          meta: {
            title: i18n.t('AppletHostDetail'),
            permissions: ['terminal.view_applethost'],
            activeMenu: '/settings/applets'
          }
        },
        {
          path: 'hosts/:id/update',
          name: 'AppletHostUpdate',
          component: () => import('@/views/settings/Applet/AppletHost/AppletHostCreateUpdate'),
          hidden: true,
          meta: {
            title: i18n.t('AppletHostUpdate'),
            permissions: ['terminal.change_applethost'],
            activeMenu: '/settings/applets'
          }
        }
      ]
    },
    {
      path: '/settings/virtual-apps',
      component: empty,
      redirect: { name: 'VirtualApps' },
      meta: {
        title: i18n.t('VirtualApps'),
        app: 'terminal',
        licenseRequired: true,
        permissions: virtualAppPermissions,
        hidden: ({ settings }) =>
          !settings.VIRTUAL_APP_ENABLED && !hasPermission('settings.change_virtualapp')
      },
      children: [
        {
          path: '',
          name: 'VirtualApps',
          component: () => import('@/views/settings/VirtualApp'),
          meta: {
            title: i18n.t('VirtualApps'),
            sidebarTabs: 'top',
            icon: 'nav-box',
            permissions: virtualAppPermissions
          }
        },
        {
          path: 'create',
          alias: '/settings/applets/virtual-apps/create',
          beforeEnter: requireVirtualApps,
          name: 'VirtualAppCreate',
          component: () => import('@/views/settings/Applet/VirtualApp/VirtualAppCreateUpdate'),
          hidden: true,
          meta: {
            title: i18n.t('VirtualAppCreate'),
            permissions: ['terminal.add_virtualapp'],
            activeMenu: '/settings/virtual-apps'
          }
        },
        {
          path: ':id',
          alias: '/settings/applets/virtual-apps/:id',
          beforeEnter: requireVirtualApps,
          name: 'VirtualAppDetail',
          component: () => import('@/views/settings/Applet/VirtualApp/VirtualAppDetail/index.vue'),
          hidden: true,
          meta: {
            title: i18n.t('VirtualAppDetail'),
            permissions: ['terminal.view_virtualapp'],
            activeMenu: '/settings/virtual-apps'
          }
        },
        {
          path: ':id/update',
          alias: '/settings/applets/virtual-apps/:id/update',
          beforeEnter: requireVirtualApps,
          name: 'VirtualAppUpdate',
          component: () => import('@/views/settings/Applet/VirtualApp/VirtualAppCreateUpdate'),
          hidden: true,
          meta: {
            title: i18n.t('VirtualAppUpdate'),
            permissions: ['terminal.change_virtualapp'],
            activeMenu: '/settings/virtual-apps'
          }
        },
        {
          path: ':id/publications/create',
          alias: '/settings/applets/virtual-apps/:id/publications/create',
          beforeEnter: requireVirtualApps,
          name: 'VirtualAppPublicationCreate',
          component: () => import('@/views/settings/Applet/VirtualApp/PublicationCreate'),
          hidden: true,
          meta: {
            title: i18n.t('Publish'),
            permissions: ['terminal.add_virtualapppublication'],
            activeMenu: '/settings/virtual-apps'
          }
        },
        {
          path: 'providers/create',
          alias: '/settings/applets/app-providers/create',
          beforeEnter: requireVirtualApps,
          name: 'AppProviderCreate',
          component: () => import('@/views/settings/Applet/AppProvider/AppProviderCreateUpdate'),
          hidden: true,
          meta: {
            title: i18n.t('AppProviderCreate'),
            permissions: ['terminal.add_appprovider'],
            activeMenu: '/settings/virtual-apps'
          }
        },
        {
          path: 'providers/:id',
          alias: '/settings/applets/app-providers/:id',
          beforeEnter: requireVirtualApps,
          name: 'AppProviderDetail',
          component: () =>
            import('@/views/settings/Applet/AppProvider/AppProviderDetail/index.vue'),
          hidden: true,
          meta: {
            title: i18n.t('AppProviderDetail'),
            permissions: ['terminal.view_appprovider'],
            activeMenu: '/settings/virtual-apps'
          }
        },
        {
          path: 'providers/:id/update',
          alias: '/settings/applets/app-providers/:id/update',
          beforeEnter: requireVirtualApps,
          name: 'AppProviderUpdate',
          component: () => import('@/views/settings/Applet/AppProvider/AppProviderCreateUpdate'),
          hidden: true,
          meta: {
            title: i18n.t('AppProviderUpdate'),
            permissions: ['terminal.change_appprovider'],
            activeMenu: '/settings/virtual-apps'
          }
        },
        {
          path: 'providers/:providerId/publications/create',
          alias: '/settings/applets/app-providers/:providerId/publications/create',
          beforeEnter: requireVirtualApps,
          name: 'AppProviderPublicationCreate',
          component: () => import('@/views/settings/Applet/VirtualApp/PublicationCreate'),
          hidden: true,
          meta: {
            title: i18n.t('Publish'),
            permissions: ['terminal.add_virtualapppublication'],
            activeMenu: '/settings/virtual-apps'
          }
        }
      ]
    },
    {
      path: '/settings/security',
      name: 'Security',
      component: () => import('@/views/settings/Security'),
      meta: {
        title: i18n.t('Security'),
        icon: 'nav-shield',
        permissions: ['settings.change_security']
      }
    },
    {
      path: '/settings/interface',
      name: 'Interface',
      component: () => import('@/views/settings/Interface'),
      meta: {
        title: i18n.t('InterfaceSettings'),
        icon: 'nav-palette',
        licenseRequired: true,
        permissions: ['settings.change_interface']
      }
    },
    {
      path: '/settings/tools',
      name: 'Tools',
      component: () => import('@/views/settings/Tool'),
      meta: {
        title: i18n.t('SystemTools'),
        icon: 'nav-tools',
        permissions: ['settings.change_systemtools']
      }
    },
    {
      path: '/settings/tasks',
      component: empty,
      redirect: {
        name: 'TaskList'
      },
      meta: {
        title: i18n.t('BaseSystemTasks'),
        icon: 'nav-tasks',
        permissions: ['settings.change_ops']
      },
      children: [
        {
          path: '',
          name: 'TaskList',
          component: () => import('@/views/settings/Task/index.vue'),
          meta: {
            title: i18n.t('SystemTasks'),
            sidebarTabs: 'top',
            permissions: ['ops.view_celerytask']
          }
        },
        {
          path: 'monitor',
          name: 'TaskMonitor',
          component: () => import('@/views/settings/Task/TaskMonitor.vue'),
          hidden: true,
          meta: {
            title: i18n.t('TaskMonitor'),
            sidebarTabs: 'top',
            sidebarTabIcon: 'nav-activity',
            permissions: ['ops.view_taskmonitor'],
            activeMenu: '/settings/tasks'
          }
        },
        {
          path: ':id',
          component: () => import('@/views/settings/Task/TaskDetail'),
          name: 'TaskDetail',
          hidden: true,
          meta: {
            title: i18n.t('TaskDetail'),
            permissions: ['ops.view_celerytask'],
            activeMenu: '/settings/tasks'
          }
        }
      ]
    },
    {
      path: '/settings/gateway-console',
      alias: '/settings/waf-console',
      name: 'JumpGateSettings',
      redirect: '/settings/jumpgate',
      meta: {
        title: i18n.t('GatewaySettings'),
        icon: 'nav-monitor',
        permissions: ['rbac.view_jdmc'],
        hidden: ({ settings }) => !hasJumpGate(settings)
      }
    },
    {
      path: '/settings/jdmc',
      name: 'DeviceManager',
      meta: {
        title: i18n.t('DeviceManager'),
        icon: 'nav-monitor',
        permissions: ['rbac.view_jdmc'],
        externalAction: {
          type: 'jdmc',
          nextPath: '/jdmc/'
        },
        // 在开启 JDMC 且有 rbac.view_jdmc 权限时，才显示
        hidden: ({ settings }) => !settings['JDMC_ENABLED']
      },
      beforeEnter: (_to, from, next) => {
        openJDMC('/jdmc/')
        redirectAfterExternalAction(from, next)
      }
    },
    {
      path: '/settings/license',
      name: 'License',
      component: () => import('@/views/settings/License'),
      meta: {
        title: i18n.t('License'),
        icon: 'nav-award',
        permissions: ['settings.change_license']
      },
      beforeEnter: (_to, from, next) => {
        if (!store.getters.publicSettings?.['JDMC_ENABLED']) {
          next()
          return
        }

        openJDMC('/jdmc/sys-management/sys-auth')
        redirectAfterExternalAction(from, next)
      }
    }
  ]
}
