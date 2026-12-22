import Layout from '@/layout'
import i18n from '@/i18n/i18n'
import { BASE_URL } from '@/utils/common/index'
import empty from '@/layout/empty'
import store from '@/store'
import { getFirstAccessibleChildPath } from '@/utils/vue'
import { hasPermission } from '@/utils/jms/permission'
import { APPROVE_PERM, shouldShowApprovals } from '@/utils/jms/opsWorkspace'

// Approvers without the RBAC permission see the entry while they have requests to process.
// Evaluated by the sidebar on render, so the count loads lazily and updates the menu.
function approvalsHidden() {
  const hasPerm = hasPermission(APPROVE_PERM)
  const count = store.getters['opsWorkspace/approvalCount']
  if (!hasPerm && count === null) {
    queueMicrotask(() => store.dispatch('opsWorkspace/loadApprovalCount'))
  }
  return !shouldShowApprovals({ hasPerm, count })
}

export default {
  path: '/workbench/',
  component: Layout,
  name: 'workbench',
  redirect: '/workbench/home',
  meta: {
    title: i18n.t('Workbench'),
    type: 'view',
    view: 'workbench',
    icon: 'nav-monitor',
    showNavSwitcher: () => {
      return store.getters.workbenchOrgs.length > 0
    },
    showOrganization: true,
    permissions: ['rbac.view_workbench']
  },
  children: [
    // 404 page must be placed at the end !!!
    {
      path: '/workbench/home',
      name: 'MyHome',
      component: () => import('@/views/workbench/overview/index.vue'),
      meta: {
        icon: 'nav-home',
        title: i18n.t('Overview'),
        disableGoBack: true,
        permissions: []
      }
    },
    {
      path: '/workbench/assets',
      name: 'MyAssets',
      component: empty,
      redirect: {
        name: 'ConnectAssets'
      },
      meta: {
        title: i18n.t('MyAssets'),
        permissions: ['perms.view_myassets']
      },
      children: [
        {
          path: '',
          name: 'ConnectAssets',
          component: () => import('@/views/workbench/myassets'),
          meta: {
            icon: 'nav-monitors',
            title: i18n.t('ConnectAssets'),
            permissions: ['perms.view_myassets']
          }
        },
        {
          path: 'file-transfer',
          name: 'FileTransfer',
          component: () => import('@/views/ops/File/index'),
          meta: {
            title: i18n.t('FileTransfer'),
            icon: 'nav-transfer',
            permissions: ['rbac.view_filemanager']
          }
        },
        {
          path: 'personal-credentials',
          name: 'PersonalCredentialList',
          component: () => import('@/views/workbench/PersonalCredential'),
          meta: {
            title: i18n.t('PersonalCredentials'),
            icon: 'nav-key',
            permissions: []
          }
        },
        {
          path: `${BASE_URL}/luna/files`,
          name: '',
          meta: {
            title: i18n.t('FileExplorer'),
            activeMenu: '/assets',
            icon: 'nav-folder',
            external: true,
            permissions: ['rbac.view_filemanager']
          }
        }
      ]
    },
    {
      path: '/workbench/ops',
      // Loads the job center workspaces, shows the switcher and reloads pages on switch.
      component: () => import('@/views/ops/Workspace/OpsLayout.vue'),
      name: 'JobCenter',
      redirect: () => getFirstAccessibleChildPath('/workbench/ops') || '/404',
      meta: {
        title: i18n.t('JobCenter'),
        icon: 'nav-tasks',
        permissions: [],
        hidden: () => {
          return !store.getters.publicSettings['SECURITY_COMMAND_EXECUTION']
        }
      },
      children: [
        {
          path: 'adhoc',
          name: 'QuickAdhoc',
          component: () => import('@/views/ops/Adhoc/QuickJob'),
          meta: {
            title: i18n.t('QuickJob'),
            icon: 'nav-bolt',
            permissions: ['ops.view_job', 'ops.add_job', 'ops.add_jobexecution']
          }
        },
        {
          path: 'job',
          name: 'Job',
          component: empty,
          redirect: {
            name: 'JobManagement'
          },
          meta: {
            title: i18n.t('BaseJobManagement'),
            icon: 'nav-tasks',
            permissions: ['ops.view_job']
          },
          children: [
            {
              path: '',
              name: 'JobManagement',
              component: () => import('@/views/ops/Job'),
              meta: {
                title: i18n.t('JobManagement'),
                permissions: ['ops.view_job']
              }
            },
            {
              path: 'create',
              component: () => import('@/views/ops/Job/JobUpdateCreate'),
              name: 'JobCreate',
              hidden: true,
              meta: {
                title: i18n.t('JobCreate'),
                permissions: ['ops.add_job'],
                activeMenu: '/workbench/ops/job'
              }
            },
            {
              path: ':id/update',
              component: () => import('@/views/ops/Job/JobUpdateCreate'),
              name: 'JobUpdate',
              hidden: true,
              meta: {
                title: i18n.t('JobUpdate'),
                permissions: ['ops.change_job'],
                activeMenu: '/workbench/ops/job'
              }
            },
            {
              path: ':id',
              component: () => import('@/views/ops/Job/JobDetail'),
              name: 'JobDetail',
              hidden: true,
              meta: {
                title: i18n.t('JobDetail'),
                permissions: ['ops.view_job'],
                activeMenu: '/workbench/ops/job'
              }
            }
          ]
        },
        {
          path: 'templates',
          name: 'Template',
          component: () => import('@/views/ops/Template'),
          meta: {
            title: i18n.t('TemplateManagement'),
            icon: 'nav-template',
            permissions: ['ops.view_adhoc|ops.view_playbook']
          }
        },
        {
          // The template market is shared by all organizations; everyone with templates can browse it.
          path: 'library',
          name: 'OpsLibrary',
          component: () => import('@/views/ops/Library/index.vue'),
          meta: {
            title: i18n.t('OpsLibrary.Title'),
            icon: 'nav-shapes',
            permissions: ['ops.view_adhoc|ops.view_playbook']
          }
        },
        {
          path: 'approvals',
          name: 'OpsAssetApprovals',
          component: () => import('@/views/ops/Approvals/index.vue'),
          hidden: approvalsHidden,
          meta: {
            title: i18n.t('OpsWorkspace.AssetApprovals'),
            icon: 'nav-user-check',
            permissions: []
          }
        },
        {
          path: 'executions',
          name: 'Execution',
          component: () => import('@/views/ops/Execution'),
          meta: {
            title: i18n.t('ExecutionHistory'),
            icon: 'nav-history',
            permissions: ['ops.view_jobexecution']
          }
        },
        {
          path: 'executions/:id',
          component: () => import('@/views/ops/Execution/ExecutionDetail'),
          name: 'ExecutionDetail',
          hidden: true,
          meta: {
            title: i18n.t('ExecutionDetail'),
            permissions: ['ops.view_jobexecution'],
            activeMenu: '/workbench/ops/executions'
          }
        },
        {
          path: 'workspace',
          name: 'OpsWorkspaceSettings',
          component: () => import('@/views/ops/Workspace/index.vue'),
          meta: {
            title: i18n.t('OpsWorkspace.Settings'),
            icon: 'nav-user-group',
            permissions: []
          }
        },
        {
          path: 'command/:id/update',
          name: 'AdhocUpdate',
          component: () => import('@/views/ops/Template/Adhoc/AdhocUpdateCreate'),
          hidden: true,
          meta: {
            title: i18n.t('AdhocUpdate'),
            permissions: ['ops.change_adhoc'],
            activeMenu: '/workbench/ops/templates'
          }
        },
        {
          path: 'command/create',
          name: 'AdhocCreate',
          hidden: true,
          component: () => import('@/views/ops/Template/Adhoc/AdhocUpdateCreate'),
          meta: {
            title: i18n.t('AdhocUpdate'),
            permissions: ['ops.add_adhoc'],
            activeMenu: '/workbench/ops/templates'
          }
        },
        {
          path: 'command/:id',
          component: () => import('@/views/ops/Template/Adhoc/AdhocDetail'),
          name: 'AdhocDetail',
          hidden: true,
          meta: {
            title: i18n.t('AdhocDetail'),
            permissions: ['ops.view_adhoc'],
            activeMenu: '/workbench/ops/templates'
          }
        },
        {
          path: 'playbook/create',
          name: 'PlaybookCreate',
          hidden: true,
          component: () => import('@/views/ops/Template/Playbook/PlaybookCreateUpdate'),
          meta: {
            title: i18n.t('CreatePlaybook'),
            permissions: ['ops.add_playbook'],
            activeMenu: '/workbench/ops/templates'
          }
        },
        {
          path: 'playbook/:id/update',
          name: 'PlaybookUpdate',
          hidden: true,
          component: () => import('@/views/ops/Template/Playbook/PlaybookCreateUpdate'),
          meta: {
            title: i18n.t('PlaybookUpdate'),
            permissions: ['ops.change_playbook'],
            activeMenu: '/workbench/ops/templates'
          }
        },
        {
          path: 'playbook/:id',
          component: () => import('@/views/ops/Template/Playbook/PlaybookDetail'),
          name: 'PlaybookDetail',
          hidden: true,
          meta: {
            title: i18n.t('PlaybookDetail'),
            permissions: ['ops.view_playbook'],
            activeMenu: '/workbench/ops/templates'
          }
        }
      ]
    },
    {
      path: '/workbench/system-tools',
      component: empty,
      name: 'WorkbenchMore',
      alwaysShow: true,
      meta: {
        title: i18n.t('MenuMore'),
        icon: 'nav-grid',
        permissions: [],
        hidden: () => {
          return !store.getters.publicSettings['TOOL_USER_ENABLED']
        }
      },
      children: [
        {
          path: '',
          name: 'SystemTools',
          component: () => import('@/views/settings/Tool'),
          meta: {
            title: i18n.t('SystemTools'),
            icon: 'nav-tools',
            permissions: ['rbac.view_systemtools']
          }
        }
      ]
    }
  ]
}
