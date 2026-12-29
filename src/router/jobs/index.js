import { defineAsyncComponent, markRaw } from 'vue'
import Layout from '@/layout'
import i18n from '@/i18n/i18n'
import empty from '@/layout/empty'
import store from '@/store'
import { getFirstAccessibleChildPath } from '@/utils/vue'
import { workspacePath } from '@/utils/jms/opsWorkspace'

const sectionNav = markRaw(
  defineAsyncComponent(() => import('@/views/ops/Workspace/WorkspaceTabs.vue'))
)
const jobs = () => import('@/views/ops/Job')
const executions = () => import('@/views/ops/Execution')
function collection(path, name, title, icon, component = jobs) {
  const permission = component === jobs ? 'ops.view_jobtemplate' : 'ops.view_jobexecution'
  return {
    path: '/jobs/' + path,
    name,
    component,
    meta: { title, icon, joined: true, disableGoBack: true, permissions: [permission] }
  }
}
// Pages that became tabs of another page: keep the query (`?workspace=`), add the tab.
const toTab = (path, tab) => (to) => ({
  path: to.params?.workspaceSlug ? workspacePath(path, to.params.workspaceSlug) : path,
  query: { ...to.query, tab },
  hash: to.hash
})
// Site notifications target the organization-wide inbox, even inside a team workspace.
function toApprovals(to) {
  const { tab, ...query } = to.query
  if (tab === 'rules') return toTab('/jobs/settings', 'rules')(to)
  if (tab === 'approved' || tab === 'rejected') query.approvalStatus = tab
  return { path: '/jobs/settings', query: { ...query, tab: 'approvals' }, hash: to.hash }
}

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
 * Collections cover joined workspaces. Resource pages and writes use one
 * workspace. Scoped aliases share the same component, name and permission checks.
 * The parameter is optional for compatibility with the original unscoped records.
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
    sidebarMenu: markRaw(
      defineAsyncComponent(() => import('@/views/ops/Workspace/WorkspaceSidebar.vue'))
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
        joined: true,
        disableGoBack: true,
        permissions: []
      }
    },
    redirectPage('/jobs/all', 'LegacyJobList', '/jobs/overview'),
    {
      path: '/jobs/quick',
      alias: workspacePath('/jobs/quick', ':workspaceSlug?'),
      name: 'QuickRunWorkspace',
      component: () => import('@/views/ops/QuickRun/index.vue'),
      meta: {
        sectionNav: markRaw(
          defineAsyncComponent(() => import('@/views/ops/QuickRun/ChooseWorkspace.vue'))
        ),
        title: i18n.t('OpsJobConsole.QuickRun'),
        icon: 'nav-bolt',
        permissions: ['ops.add_jobexecution|rbac.view_filemanager']
      }
    },
    collection('favorites', 'FavoriteJobs', i18n.t('OpsJobConsole.Favorites'), 'action-star'),
    collection('recent', 'RecentJobs', i18n.t('RecentlyUsed'), 'nav-clock'),
    collection('history', 'AllExecutions', i18n.t('ExecutionRecords'), 'nav-history', executions),
    collection('scheduled', 'ScheduledJobs', i18n.t('OpsJobConsole.Schedules'), 'nav-calendar'),
    {
      path: '/jobs/schedules',
      alias: workspacePath('/jobs/schedules', ':workspaceSlug?'),
      name: 'WorkspaceSchedules',
      component: jobs,
      meta: {
        sectionNav,
        title: i18n.t('OpsJobConsole.Schedules'),
        permissions: ['ops.view_jobtemplate']
      }
    },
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
      // Shared quick execution form, with old file transfer links (`?tab=file`).
      path: '/jobs/quick-job',
      alias: workspacePath('/jobs/quick-job', ':workspaceSlug?'),
      name: 'QuickAdhoc',
      component: () => import('@/views/ops/QuickRun/index.vue'),
      hidden: () => !store.getters['opsWorkspace/perms'].quickRun,
      meta: {
        sectionNav,
        title: i18n.t('OpsJobConsole.QuickRun'),
        icon: 'nav-bolt',
        permissions: ['ops.add_jobexecution|rbac.view_filemanager']
      }
    },
    redirectPage('/jobs/file-transfer', 'OpsFileTransfer', toTab('/jobs/quick-job', 'file')),
    {
      path: '/jobs/job-templates',
      alias: workspacePath('/jobs/job-templates', ':workspaceSlug?'),
      component: empty,
      redirect: { name: 'JobManagement' },
      meta: {
        sectionNav,
        title: i18n.t('JobTemplate'),
        menuTitle: i18n.t('OpsJobConsole.JobsMenu'),
        icon: 'nav-tasks',
        permissions: ['ops.view_jobtemplate']
      },
      children: [
        {
          path: '',
          name: 'JobManagement',
          component: jobs,
          meta: {
            title: i18n.t('OpsJobConsole.AllJobs'),
            menuTitle: i18n.t('OpsJobConsole.JobsMenu'),
            permissions: ['ops.view_jobtemplate']
          }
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
      alias: workspacePath('/jobs/executions', ':workspaceSlug?'),
      component: empty,
      redirect: { name: 'Execution' },
      meta: {
        sectionNav,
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
        menuTitle: i18n.t('OpsJobConsole.Resources'),
        icon: 'nav-template',
        permissions: [
          'ops.view_script|ops.view_project|ops.view_inventory|ops.view_variableset|ops.view_credential'
        ]
      },
      children: [
        {
          path: '/jobs/scripts',
          alias: workspacePath('/jobs/scripts', ':workspaceSlug?'),
          component: empty,
          redirect: { name: 'ScriptList' },
          meta: {
            sectionNav,
            title: i18n.t('OpsRevision.Fields.project'),
            menuTitle: i18n.t('OpsJobConsole.ScriptsMenu'),
            icon: 'nav-terminal',
            permissions: ['ops.view_script|ops.view_project']
          },
          children: [
            {
              path: '',
              name: 'ScriptList',
              component: () => import('@/views/ops/Template/index.vue'),
              meta: {
                title: i18n.t('OpsJobConsole.Jobs'),
                menuTitle: i18n.t('OpsJobConsole.ScriptsMenu'),
                permissions: ['ops.view_script|ops.view_project']
              }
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
          alias: workspacePath('/jobs/projects', ':workspaceSlug?'),
          hidden: true,
          component: empty,
          redirect: { name: 'ProjectList' },
          meta: {
            sectionNav,
            title: i18n.t('OpsRevision.Fields.project'),
            icon: 'nav-folder',
            permissions: ['ops.view_project']
          },
          children: [
            redirectPage('', 'ProjectList', toTab('/jobs/scripts', 'projects')),
            hiddenPage(
              'create',
              'PlaybookCreate',
              () => import('@/views/ops/Template/Playbook/PlaybookCreateUpdate'),
              {
                title: i18n.t('PlaybookProjectCreate'),
                permissions: ['ops.add_project'],
                activeMenu: '/jobs/scripts'
              }
            ),
            hiddenPage(
              ':id/update',
              'PlaybookUpdate',
              () => import('@/views/ops/Template/Playbook/PlaybookCreateUpdate'),
              {
                title: i18n.t('PlaybookProjectUpdate'),
                permissions: ['ops.change_project'],
                activeMenu: '/jobs/scripts'
              }
            ),
            hiddenPage(
              ':id',
              'PlaybookDetail',
              () => import('@/views/ops/Template/Playbook/PlaybookDetail'),
              {
                title: i18n.t('PlaybookProjectDetail'),
                permissions: ['ops.view_project'],
                activeMenu: '/jobs/scripts'
              }
            )
          ]
        },
        {
          path: '/jobs/inventories',
          alias: workspacePath('/jobs/inventories', ':workspaceSlug?'),
          component: empty,
          redirect: { name: 'InventoryList' },
          meta: {
            sectionNav,
            title: i18n.t('OpsInventory.Environment'),
            icon: 'nav-server',
            permissions: ['ops.view_inventory|ops.view_variableset|ops.view_credential']
          },
          children: [
            {
              path: '',
              name: 'InventoryList',
              component: () => import('@/views/ops/Template/index.vue'),
              meta: {
                title: i18n.t('OpsJobConsole.Jobs'),
                permissions: ['ops.view_inventory|ops.view_variableset|ops.view_credential']
              }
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
        redirectPage('/jobs/variables', 'OpsVariablesAndCredentials', (to) =>
          toTab(
            '/jobs/inventories',
            to.query.tab === 'credentials' ? 'credentials' : 'variable-sets'
          )(to)
        ),
        {
          path: '/jobs/variable-sets',
          alias: workspacePath('/jobs/variable-sets', ':workspaceSlug?'),
          component: empty,
          hidden: true,
          redirect: { name: 'VariableSetList' },
          meta: {
            sectionNav,
            title: i18n.t('OpsVariableSet.Variables'),
            icon: 'nav-sliders',
            permissions: ['ops.view_variableset']
          },
          children: [
            redirectPage('', 'VariableSetList', toTab('/jobs/inventories', 'variable-sets')),
            hiddenPage(
              'create',
              'VariableSetCreate',
              () => import('@/views/ops/VariableSet/VariableSetCreateUpdate.vue'),
              {
                title: i18n.t('OpsVariableSet.Create'),
                permissions: ['ops.add_variableset'],
                activeMenu: '/jobs/inventories'
              }
            ),
            hiddenPage(
              ':id/update',
              'VariableSetUpdate',
              () => import('@/views/ops/VariableSet/VariableSetCreateUpdate.vue'),
              {
                title: i18n.t('OpsVariableSet.Update'),
                permissions: ['ops.change_variableset'],
                activeMenu: '/jobs/inventories'
              }
            ),
            hiddenPage(
              ':id',
              'VariableSetDetail',
              () => import('@/views/ops/VariableSet/VariableSetDetail/index.vue'),
              {
                title: i18n.t('OpsVariableSet.Detail'),
                permissions: ['ops.view_variableset'],
                activeMenu: '/jobs/inventories'
              }
            )
          ]
        },
        {
          path: '/jobs/credentials',
          alias: workspacePath('/jobs/credentials', ':workspaceSlug?'),
          component: empty,
          hidden: true,
          redirect: { name: 'CredentialList' },
          meta: {
            sectionNav,
            title: i18n.t('OpsCredential.Title'),
            icon: 'nav-key',
            permissions: ['ops.view_credential']
          },
          children: [
            redirectPage('', 'CredentialList', toTab('/jobs/inventories', 'credentials')),
            hiddenPage(
              'create',
              'CredentialCreate',
              () => import('@/views/ops/Credential/CredentialCreateUpdate.vue'),
              {
                title: i18n.t('OpsCredential.Create'),
                permissions: ['ops.add_credential'],
                activeMenu: '/jobs/inventories'
              }
            ),
            hiddenPage(
              ':id/update',
              'CredentialUpdate',
              () => import('@/views/ops/Credential/CredentialCreateUpdate.vue'),
              {
                title: i18n.t('OpsCredential.Update'),
                permissions: ['ops.change_credential'],
                activeMenu: '/jobs/inventories'
              }
            ),
            hiddenPage(
              ':id',
              'CredentialDetail',
              () => import('@/views/ops/Credential/CredentialDetail/index.vue'),
              {
                title: i18n.t('OpsCredential.Detail'),
                permissions: ['ops.view_credential'],
                activeMenu: '/jobs/inventories'
              }
            )
          ]
        }
      ]
    },
    redirectPage('/jobs/space', 'OpsWorkspaceHome', '/jobs/settings'),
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
    redirectPage('/jobs/pool', 'OpsWorkspacePool', toTab('/jobs/settings', 'pool')),
    redirectPage('/jobs/members', 'OpsWorkspaceMembers', toTab('/jobs/settings', 'members')),
    redirectPage('/jobs/collaboration', 'OpsCollaboration', '/jobs/library'),
    {
      path: '/jobs/settings',
      alias: workspacePath('/jobs/settings', ':workspaceSlug?'),
      name: 'OpsWorkspaceSettings',
      hidden: true,
      component: () => import('@/views/ops/Workspace/index.vue'),
      beforeEnter: (to) => {
        if (to.query.tab === 'pending') {
          return {
            path: to.path,
            query: { ...to.query, tab: 'approvals', approvalScope: 'current' },
            hash: to.hash
          }
        }
      },
      meta: {
        sectionNav,
        title: i18n.t('OpsWorkspace.Settings'),
        icon: 'nav-setting',
        cacheIgnoreQueryKeys: ['approvalScope', 'approvalStatus'],
        permissions: []
      }
    },
    redirectPage('/jobs/approvals', 'OpsAssetApprovals', toApprovals),
    redirectPage('/jobs/asset-requests', 'WorkspaceAssetRequestList', toApprovals),
    redirectPage(
      '/jobs/auto-approval-rules',
      'WorkspaceAutoApprovalRuleList',
      toTab('/jobs/settings', 'rules')
    ),
    hiddenPage(
      '/jobs/auto-approval-rules/create',
      'WorkspaceAutoApprovalRuleCreate',
      () => import('@/views/ops/WorkspaceAdmin/AutoApprovalRuleCreateUpdate.vue'),
      {
        title: i18n.t('OpsWorkspace.CreateAutoApprovalRule'),
        permissions: ['workspaces.add_workspaceassetautoapprovalrule'],
        activeMenu: '/jobs/settings'
      }
    ),
    hiddenPage(
      '/jobs/auto-approval-rules/:id/update',
      'WorkspaceAutoApprovalRuleUpdate',
      () => import('@/views/ops/WorkspaceAdmin/AutoApprovalRuleCreateUpdate.vue'),
      {
        title: i18n.t('OpsWorkspace.UpdateAutoApprovalRule'),
        permissions: ['workspaces.change_workspaceassetautoapprovalrule'],
        activeMenu: '/jobs/settings'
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
