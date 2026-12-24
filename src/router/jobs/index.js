import { defineAsyncComponent, markRaw } from 'vue'
import Layout from '@/layout'
import i18n from '@/i18n/i18n'
import empty from '@/layout/empty'
import store from '@/store'
import { hasPermission } from '@/utils/jms/permission'
import {
  APPROVAL_PAGE_PERMS,
  JOB_CONSOLE_HOME,
  shouldShowApprovals
} from '@/utils/jms/opsWorkspace'
import { getFirstAccessibleChildPath } from '@/utils/vue'

// Sidebar entries that depend on the current workspace. Read during render, so the menu
// follows the workspace as it loads.
const workspacePerms = () => store.getters['opsWorkspace/perms']
const notTeam = () => !workspacePerms().isTeam
const cannotQuickRun = () => !workspacePerms().quickRun
const noApprovals = () =>
  !shouldShowApprovals({
    hasPerm: APPROVAL_PAGE_PERMS.some((perm) => hasPermission(perm)),
    count: store.getters['opsWorkspace/approvalCount']
  })
// Pages that became tabs of another page: keep the query (`?workspace=`), add the tab.
const toTab = (path, tab) => (to) => ({ path, query: { ...to.query, tab }, hash: to.hash })
// Tabs of team workspaces: the personal workspace opens the overview instead.
const toTeamTab = (tab) => (to) => (notTeam() ? JOB_CONSOLE_HOME : toTab('/jobs/settings', tab)(to))

function hiddenPage(path, name, component, { title, permissions, activeMenu }) {
  return { path, name, component, hidden: true, meta: { title, permissions, activeMenu } }
}

function redirectPage(path, name, redirect) {
  return { path, name, hidden: true, redirect, meta: { permissions: [] } }
}

// `base` followed by what a `:rest(.*)*` param matched.
function withRest(base, to) {
  const rest = to.params.rest
  const tail = Array.isArray(rest) ? rest.join('/') : rest || ''
  return tail ? `${base}/${tail}` : base
}

function legacyRedirect(path, target) {
  return {
    path,
    hidden: true,
    redirect: (to) => {
      const { tab, ...query } = to.query
      return { path: target(to), query, hash: to.hash }
    },
    meta: { permissions: [] }
  }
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
      // Commands and file transfers, as tabs (`?tab=file`).
      path: '/jobs/quick-job',
      name: 'QuickAdhoc',
      component: () => import('@/views/ops/QuickRun/index.vue'),
      hidden: cannotQuickRun,
      meta: {
        title: i18n.t('OpsJobConsole.QuickRun'),
        icon: 'nav-bolt',
        permissions: ['ops.add_jobexecution|rbac.view_filemanager']
      }
    },
    redirectPage('/jobs/file-transfer', 'OpsFileTransfer', toTab('/jobs/quick-job', 'file')),
    {
      path: '/jobs/job-templates',
      component: empty,
      redirect: { name: 'JobManagement' },
      meta: {
        title: i18n.t('JobTemplate'),
        icon: 'nav-tasks',
        permissions: ['ops.view_jobtemplate']
      },
      children: [
        {
          path: '',
          name: 'JobManagement',
          component: () => import('@/views/ops/Job'),
          meta: { title: i18n.t('JobTemplate'), permissions: ['ops.view_jobtemplate'] }
        },
        hiddenPage('create', 'JobCreate', () => import('@/views/ops/Job/JobUpdateCreate'), {
          title: i18n.t('JobTemplateCreate'),
          permissions: ['ops.add_jobtemplate'],
          activeMenu: '/jobs/job-templates'
        }),
        hiddenPage(':id/update', 'JobUpdate', () => import('@/views/ops/Job/JobUpdateCreate'), {
          title: i18n.t('JobTemplateUpdate'),
          permissions: ['ops.change_jobtemplate'],
          activeMenu: '/jobs/job-templates'
        }),
        hiddenPage(':id', 'JobDetail', () => import('@/views/ops/Job/JobDetail'), {
          title: i18n.t('JobTemplateDetail'),
          permissions: ['ops.view_jobtemplate'],
          activeMenu: '/jobs/job-templates'
        })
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
      path: '/jobs/resources',
      component: empty,
      redirect: () => getFirstAccessibleChildPath('/jobs/resources') || '/jobs/overview',
      meta: {
        title: i18n.t('Resource'),
        icon: 'nav-template',
        permissions: [
          'ops.view_script|ops.view_project|ops.view_inventory|ops.view_variableset|ops.view_credential'
        ]
      },
      children: [
        {
          path: '/jobs/scripts',
          component: empty,
          redirect: { name: 'ScriptList' },
          meta: { title: i18n.t('Script'), icon: 'nav-terminal', permissions: ['ops.view_script'] },
          children: [
            {
              path: '',
              name: 'ScriptList',
              component: () => import('@/views/ops/Template/Adhoc.vue'),
              meta: { title: i18n.t('Script'), permissions: ['ops.view_script'] }
            },
            hiddenPage(
              'create',
              'AdhocCreate',
              () => import('@/views/ops/Template/Adhoc/AdhocUpdateCreate'),
              {
                title: i18n.t('ScriptCreate'),
                permissions: ['ops.add_script'],
                activeMenu: '/jobs/scripts'
              }
            ),
            hiddenPage(
              ':id/update',
              'AdhocUpdate',
              () => import('@/views/ops/Template/Adhoc/AdhocUpdateCreate'),
              {
                title: i18n.t('ScriptUpdate'),
                permissions: ['ops.change_script'],
                activeMenu: '/jobs/scripts'
              }
            ),
            hiddenPage(
              ':id',
              'AdhocDetail',
              () => import('@/views/ops/Template/Adhoc/AdhocDetail'),
              {
                title: i18n.t('ScriptDetail'),
                permissions: ['ops.view_script'],
                activeMenu: '/jobs/scripts'
              }
            )
          ]
        },
        {
          path: '/jobs/projects',
          component: empty,
          redirect: { name: 'ProjectList' },
          meta: {
            title: i18n.t('PlaybookProject'),
            icon: 'nav-folder',
            permissions: ['ops.view_project']
          },
          children: [
            {
              path: '',
              name: 'ProjectList',
              component: () => import('@/views/ops/Template/Playbook.vue'),
              meta: { title: i18n.t('PlaybookProject'), permissions: ['ops.view_project'] }
            },
            hiddenPage(
              'create',
              'PlaybookCreate',
              () => import('@/views/ops/Template/Playbook/PlaybookCreateUpdate'),
              {
                title: i18n.t('PlaybookProjectCreate'),
                permissions: ['ops.add_project'],
                activeMenu: '/jobs/projects'
              }
            ),
            hiddenPage(
              ':id/update',
              'PlaybookUpdate',
              () => import('@/views/ops/Template/Playbook/PlaybookCreateUpdate'),
              {
                title: i18n.t('PlaybookProjectUpdate'),
                permissions: ['ops.change_project'],
                activeMenu: '/jobs/projects'
              }
            ),
            hiddenPage(
              ':id',
              'PlaybookDetail',
              () => import('@/views/ops/Template/Playbook/PlaybookDetail'),
              {
                title: i18n.t('PlaybookProjectDetail'),
                permissions: ['ops.view_project'],
                activeMenu: '/jobs/projects'
              }
            )
          ]
        },
        {
          path: '/jobs/inventories',
          component: empty,
          redirect: { name: 'InventoryList' },
          meta: {
            title: i18n.t('OpsInventory.Title'),
            icon: 'nav-server',
            permissions: ['ops.view_inventory']
          },
          children: [
            {
              path: '',
              name: 'InventoryList',
              component: () => import('@/views/ops/Inventory/InventoryList.vue'),
              meta: { title: i18n.t('OpsInventory.Title'), permissions: ['ops.view_inventory'] }
            },
            hiddenPage(
              'create',
              'InventoryCreate',
              () => import('@/views/ops/Inventory/InventoryCreateUpdate.vue'),
              {
                title: i18n.t('OpsInventory.Create'),
                permissions: ['ops.add_inventory'],
                activeMenu: '/jobs/inventories'
              }
            ),
            hiddenPage(
              ':id/update',
              'InventoryUpdate',
              () => import('@/views/ops/Inventory/InventoryCreateUpdate.vue'),
              {
                title: i18n.t('OpsInventory.Update'),
                permissions: ['ops.change_inventory'],
                activeMenu: '/jobs/inventories'
              }
            ),
            hiddenPage(
              ':id',
              'InventoryDetail',
              () => import('@/views/ops/Inventory/InventoryDetail/index.vue'),
              {
                title: i18n.t('OpsInventory.Detail'),
                permissions: ['ops.view_inventory'],
                activeMenu: '/jobs/inventories'
              }
            )
          ]
        },
        {
          // Variable sets and credentials, as tabs (`?tab=credentials`).
          path: '/jobs/variables',
          name: 'OpsVariablesAndCredentials',
          component: () => import('@/views/ops/VariableSet/VariablesAndCredentials.vue'),
          meta: {
            title: i18n.t('OpsJobConsole.VariablesAndCredentials'),
            icon: 'nav-sliders',
            permissions: ['ops.view_variableset|ops.view_credential']
          }
        },
        {
          path: '/jobs/variable-sets',
          component: empty,
          hidden: true,
          redirect: { name: 'VariableSetList' },
          meta: {
            title: i18n.t('OpsVariableSet.Title'),
            icon: 'nav-sliders',
            permissions: ['ops.view_variableset']
          },
          children: [
            redirectPage('', 'VariableSetList', toTab('/jobs/variables', 'variable-sets')),
            hiddenPage(
              'create',
              'VariableSetCreate',
              () => import('@/views/ops/VariableSet/VariableSetCreateUpdate.vue'),
              {
                title: i18n.t('OpsVariableSet.Create'),
                permissions: ['ops.add_variableset'],
                activeMenu: '/jobs/variables'
              }
            ),
            hiddenPage(
              ':id/update',
              'VariableSetUpdate',
              () => import('@/views/ops/VariableSet/VariableSetCreateUpdate.vue'),
              {
                title: i18n.t('OpsVariableSet.Update'),
                permissions: ['ops.change_variableset'],
                activeMenu: '/jobs/variables'
              }
            ),
            hiddenPage(
              ':id',
              'VariableSetDetail',
              () => import('@/views/ops/VariableSet/VariableSetDetail/index.vue'),
              {
                title: i18n.t('OpsVariableSet.Detail'),
                permissions: ['ops.view_variableset'],
                activeMenu: '/jobs/variables'
              }
            )
          ]
        },
        {
          path: '/jobs/credentials',
          component: empty,
          hidden: true,
          redirect: { name: 'CredentialList' },
          meta: {
            title: i18n.t('OpsCredential.Title'),
            icon: 'nav-key',
            permissions: ['ops.view_credential']
          },
          children: [
            redirectPage('', 'CredentialList', toTab('/jobs/variables', 'credentials')),
            hiddenPage(
              'create',
              'CredentialCreate',
              () => import('@/views/ops/Credential/CredentialCreateUpdate.vue'),
              {
                title: i18n.t('OpsCredential.Create'),
                permissions: ['ops.add_credential'],
                activeMenu: '/jobs/variables'
              }
            ),
            hiddenPage(
              ':id/update',
              'CredentialUpdate',
              () => import('@/views/ops/Credential/CredentialCreateUpdate.vue'),
              {
                title: i18n.t('OpsCredential.Update'),
                permissions: ['ops.change_credential'],
                activeMenu: '/jobs/variables'
              }
            ),
            hiddenPage(
              ':id',
              'CredentialDetail',
              () => import('@/views/ops/Credential/CredentialDetail/index.vue'),
              {
                title: i18n.t('OpsCredential.Detail'),
                permissions: ['ops.view_credential'],
                activeMenu: '/jobs/variables'
              }
            )
          ]
        }
      ]
    },
    {
      path: '/jobs/space',
      component: empty,
      redirect: '/jobs/settings',
      meta: {
        title: i18n.t('OpsWorkspace.Workspace'),
        icon: 'nav-user-group',
        permissions: []
      },
      children: [
        {
          // Settings, members and the asset pool of the current workspace, as tabs.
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
      // Opened from the workspace switcher; organization administrators manage every
      // team workspace of the organization here (`?tab=team`, moved from the console).
      path: '/jobs/workspaces',
      name: 'OpsWorkspaceList',
      component: () => import('@/views/ops/Workspace/WorkspaceList.vue'),
      hidden: true,
      meta: {
        title: i18n.t('OpsWorkspace.AllWorkspaces'),
        permissions: []
      }
    },
    redirectPage('/jobs/team-workspaces', 'TeamWorkspaceList', toTab('/jobs/workspaces', 'team')),
    hiddenPage(
      '/jobs/team-workspaces/create',
      'TeamWorkspaceCreate',
      () => import('@/views/ops/WorkspaceAdmin/WorkspaceCreateUpdate.vue'),
      {
        title: i18n.t('OpsWorkspace.CreateTeam'),
        permissions: ['workspaces.add_workspace'],
        activeMenu: '/jobs/settings'
      }
    ),
    hiddenPage(
      '/jobs/team-workspaces/:id/update',
      'TeamWorkspaceUpdate',
      () => import('@/views/ops/WorkspaceAdmin/WorkspaceCreateUpdate.vue'),
      {
        title: i18n.t('OpsWorkspace.Edit'),
        permissions: ['workspaces.change_workspace'],
        activeMenu: '/jobs/settings'
      }
    ),
    hiddenPage(
      '/jobs/team-workspaces/:id',
      'TeamWorkspaceDetail',
      () => import('@/views/ops/WorkspaceAdmin/WorkspaceDetail/index.vue'),
      {
        title: i18n.t('OpsWorkspace.Detail'),
        permissions: ['workspaces.view_workspace'],
        activeMenu: '/jobs/settings'
      }
    ),
    redirectPage('/jobs/pool', 'OpsWorkspacePool', toTeamTab('pool')),
    redirectPage('/jobs/members', 'OpsWorkspaceMembers', toTeamTab('members')),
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
            permissions: ['ops.view_script|ops.view_project']
          }
        },
        {
          // Requests to approve, and for administrators the automatic approval rules
          // (`?tab=rules`, moved from the console).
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
    },
    redirectPage(
      '/jobs/asset-requests',
      'WorkspaceAssetRequestList',
      toTab('/jobs/approvals', 'pending')
    ),
    redirectPage(
      '/jobs/auto-approval-rules',
      'WorkspaceAutoApprovalRuleList',
      toTab('/jobs/approvals', 'rules')
    ),
    hiddenPage(
      '/jobs/auto-approval-rules/create',
      'WorkspaceAutoApprovalRuleCreate',
      () => import('@/views/ops/WorkspaceAdmin/AutoApprovalRuleCreateUpdate.vue'),
      {
        title: i18n.t('OpsWorkspace.CreateAutoApprovalRule'),
        permissions: ['workspaces.add_workspaceassetautoapprovalrule'],
        activeMenu: '/jobs/approvals'
      }
    ),
    hiddenPage(
      '/jobs/auto-approval-rules/:id/update',
      'WorkspaceAutoApprovalRuleUpdate',
      () => import('@/views/ops/WorkspaceAdmin/AutoApprovalRuleCreateUpdate.vue'),
      {
        title: i18n.t('OpsWorkspace.UpdateAutoApprovalRule'),
        permissions: ['workspaces.change_workspaceassetautoapprovalrule'],
        activeMenu: '/jobs/approvals'
      }
    ),
    // Paths before the resource rename (design 11.2, R1).
    legacyRedirect('/jobs/job/:rest(.*)*', (to) => withRest('/jobs/job-templates', to)),
    legacyRedirect('/jobs/templates', (to) =>
      to.query.tab === 'Playbook' ? '/jobs/projects' : '/jobs/scripts'
    ),
    legacyRedirect('/jobs/command/:rest(.*)*', (to) => withRest('/jobs/scripts', to)),
    legacyRedirect('/jobs/playbook/:rest(.*)*', (to) => withRest('/jobs/projects', to))
  ]
}
