import { defineAsyncComponent, markRaw } from 'vue'
import Layout from '@/layout'
import i18n from '@/i18n/i18n'
import empty from '@/layout/empty'
import store from '@/store'
import { hasPermission } from '@/utils/jms/permission'
import { APPROVE_PERM, JOB_CONSOLE_HOME, shouldShowApprovals } from '@/utils/jms/opsWorkspace'
import { getFirstAccessibleChildPath } from '@/utils/vue'

// Sidebar entries that depend on the current workspace. Read during render, so the menu
// follows the workspace as it loads.
const workspacePerms = () => store.getters['opsWorkspace/perms']
const notTeam = () => !workspacePerms().isTeam
const cannotQuickRun = () => !workspacePerms().quickRun
// The workspace guard runs first (guards.js), so the current workspace is known here.
const teamOnly = () => workspacePerms().isTeam || JOB_CONSOLE_HOME
const noApprovals = () =>
  !shouldShowApprovals({
    hasPerm: hasPermission(APPROVE_PERM),
    count: store.getters['opsWorkspace/approvalCount']
  })

function hiddenPage(path, name, component, { title, permissions, activeMenu }) {
  return { path, name, component, hidden: true, meta: { title, permissions, activeMenu } }
}

/**
 * The job console (作业台): jobs, templates and executions of the workspace chosen in the
 * sidebar, like the organization. Links name a workspace with `?workspace=<id|personal>`.
 */
export default {
  path: '/jobs/',
  component: Layout,
  name: 'jobs',
  redirect: '/jobs/overview',
  meta: {
    title: i18n.t('JobConsole'),
    icon: 'nav-tasks',
    view: 'jobs',
    type: 'view',
    // Job console pages use the organizations of the workbench.
    showNavSwitcher: () => store.getters.workbenchOrgs.length > 0,
    showOrganization: true,
    // Kept raw: route meta ends up in the reactive store.
    sidebarHeader: markRaw(
      defineAsyncComponent(() => import('@/views/ops/Workspace/WorkspaceSwitcher.vue'))
    ),
    permissions: ['rbac.view_workbench'],
    hidden: () => !store.getters.publicSettings['SECURITY_COMMAND_EXECUTION']
  },
  children: [
    {
      path: '/jobs/overview',
      name: 'JobConsoleOverview',
      component: () => import('@/views/ops/Overview/index.vue'),
      meta: {
        title: i18n.t('Overview'),
        icon: 'nav-dashboard',
        disableGoBack: true,
        permissions: []
      }
    },
    {
      path: '/jobs/quick-job',
      name: 'QuickAdhoc',
      component: () => import('@/views/ops/Adhoc/QuickJob'),
      hidden: cannotQuickRun,
      meta: {
        title: i18n.t('QuickJob'),
        icon: 'nav-bolt',
        permissions: ['ops.view_job', 'ops.add_job', 'ops.add_jobexecution']
      }
    },
    {
      path: '/jobs/file-transfer',
      name: 'OpsFileTransfer',
      component: () => import('@/views/ops/File/index'),
      hidden: cannotQuickRun,
      meta: {
        title: i18n.t('FileTransfer'),
        icon: 'nav-transfer',
        permissions: ['rbac.view_filemanager']
      }
    },
    {
      path: '/jobs/job',
      component: empty,
      redirect: { name: 'JobManagement' },
      meta: {
        title: i18n.t('JobManagement'),
        icon: 'nav-tasks',
        permissions: ['ops.view_job']
      },
      children: [
        {
          path: '',
          name: 'JobManagement',
          component: () => import('@/views/ops/Job'),
          meta: { title: i18n.t('JobManagement'), permissions: ['ops.view_job'] }
        },
        hiddenPage('create', 'JobCreate', () => import('@/views/ops/Job/JobUpdateCreate'), {
          title: i18n.t('JobCreate'),
          permissions: ['ops.add_job'],
          activeMenu: '/jobs/job'
        }),
        hiddenPage(':id/update', 'JobUpdate', () => import('@/views/ops/Job/JobUpdateCreate'), {
          title: i18n.t('JobUpdate'),
          permissions: ['ops.change_job'],
          activeMenu: '/jobs/job'
        }),
        hiddenPage(':id', 'JobDetail', () => import('@/views/ops/Job/JobDetail'), {
          title: i18n.t('JobDetail'),
          permissions: ['ops.view_job'],
          activeMenu: '/jobs/job'
        })
      ]
    },
    {
      path: '/jobs/templates',
      component: empty,
      redirect: { name: 'Template' },
      meta: {
        title: i18n.t('TemplateManagement'),
        icon: 'nav-template',
        permissions: ['ops.view_adhoc|ops.view_playbook']
      },
      children: [
        {
          path: '',
          name: 'Template',
          component: () => import('@/views/ops/Template'),
          meta: {
            title: i18n.t('TemplateManagement'),
            permissions: ['ops.view_adhoc|ops.view_playbook']
          }
        },
        hiddenPage(
          '/jobs/command/create',
          'AdhocCreate',
          () => import('@/views/ops/Template/Adhoc/AdhocUpdateCreate'),
          {
            title: i18n.t('AdhocUpdate'),
            permissions: ['ops.add_adhoc'],
            activeMenu: '/jobs/templates'
          }
        ),
        hiddenPage(
          '/jobs/command/:id/update',
          'AdhocUpdate',
          () => import('@/views/ops/Template/Adhoc/AdhocUpdateCreate'),
          {
            title: i18n.t('AdhocUpdate'),
            permissions: ['ops.change_adhoc'],
            activeMenu: '/jobs/templates'
          }
        ),
        hiddenPage(
          '/jobs/command/:id',
          'AdhocDetail',
          () => import('@/views/ops/Template/Adhoc/AdhocDetail'),
          {
            title: i18n.t('AdhocDetail'),
            permissions: ['ops.view_adhoc'],
            activeMenu: '/jobs/templates'
          }
        ),
        hiddenPage(
          '/jobs/playbook/create',
          'PlaybookCreate',
          () => import('@/views/ops/Template/Playbook/PlaybookCreateUpdate'),
          {
            title: i18n.t('CreatePlaybook'),
            permissions: ['ops.add_playbook'],
            activeMenu: '/jobs/templates'
          }
        ),
        hiddenPage(
          '/jobs/playbook/:id/update',
          'PlaybookUpdate',
          () => import('@/views/ops/Template/Playbook/PlaybookCreateUpdate'),
          {
            title: i18n.t('PlaybookUpdate'),
            permissions: ['ops.change_playbook'],
            activeMenu: '/jobs/templates'
          }
        ),
        hiddenPage(
          '/jobs/playbook/:id',
          'PlaybookDetail',
          () => import('@/views/ops/Template/Playbook/PlaybookDetail'),
          {
            title: i18n.t('PlaybookDetail'),
            permissions: ['ops.view_playbook'],
            activeMenu: '/jobs/templates'
          }
        )
      ]
    },
    {
      path: '/jobs/executions',
      component: empty,
      redirect: { name: 'Execution' },
      meta: {
        title: i18n.t('ExecutionHistory'),
        icon: 'nav-history',
        permissions: ['ops.view_jobexecution']
      },
      children: [
        {
          path: '',
          name: 'Execution',
          component: () => import('@/views/ops/Execution'),
          meta: { title: i18n.t('ExecutionHistory'), permissions: ['ops.view_jobexecution'] }
        },
        hiddenPage(
          ':id',
          'ExecutionDetail',
          () => import('@/views/ops/Execution/ExecutionDetail'),
          {
            title: i18n.t('ExecutionDetail'),
            permissions: ['ops.view_jobexecution'],
            activeMenu: '/jobs/executions'
          }
        )
      ]
    },
    {
      path: '/jobs/space',
      component: empty,
      redirect: () => getFirstAccessibleChildPath('/jobs/space') || '/jobs/overview',
      meta: {
        title: i18n.t('OpsWorkspace.Workspace'),
        icon: 'nav-user-group',
        permissions: []
      },
      children: [
        {
          path: '/jobs/workspaces',
          name: 'OpsWorkspaceList',
          component: () => import('@/views/ops/Workspace/WorkspaceList.vue'),
          meta: {
            title: i18n.t('OpsWorkspace.AllWorkspaces'),
            icon: 'nav-grid',
            permissions: []
          }
        },
        {
          path: '/jobs/pool',
          name: 'OpsWorkspacePool',
          beforeEnter: teamOnly,
          component: () => import('@/views/ops/Workspace/Pool.vue'),
          hidden: notTeam,
          meta: {
            title: i18n.t('OpsWorkspace.AssetPool'),
            icon: 'nav-monitors',
            permissions: []
          }
        },
        {
          path: '/jobs/members',
          name: 'OpsWorkspaceMembers',
          beforeEnter: teamOnly,
          component: () => import('@/views/ops/Workspace/Members.vue'),
          hidden: notTeam,
          meta: {
            title: i18n.t('Members'),
            icon: 'nav-user',
            permissions: []
          }
        },
        {
          path: '/jobs/settings',
          name: 'OpsWorkspaceSettings',
          component: () => import('@/views/ops/Workspace/index.vue'),
          meta: {
            title: i18n.t('OpsWorkspace.Settings'),
            icon: 'nav-setting',
            permissions: []
          }
        }
      ]
    },
    {
      path: '/jobs/collaboration',
      component: empty,
      redirect: () => getFirstAccessibleChildPath('/jobs/collaboration') || '/jobs/overview',
      meta: {
        title: i18n.t('OpsWorkspace.Collaboration'),
        icon: 'nav-shapes',
        permissions: []
      },
      children: [
        {
          path: '/jobs/library',
          name: 'OpsLibrary',
          component: () => import('@/views/ops/Library/index.vue'),
          meta: {
            title: i18n.t('OpsLibrary.Title'),
            icon: 'nav-shapes',
            permissions: ['ops.view_adhoc|ops.view_playbook']
          }
        },
        {
          path: '/jobs/approvals',
          name: 'OpsAssetApprovals',
          component: () => import('@/views/ops/Approvals/index.vue'),
          hidden: noApprovals,
          meta: {
            title: i18n.t('OpsWorkspace.AssetApprovals'),
            icon: 'nav-user-check',
            permissions: []
          }
        }
      ]
    }
  ]
}
