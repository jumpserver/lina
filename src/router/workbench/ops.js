import i18n from '@/i18n/i18n'
import empty from '@/layout/empty'
import store from '@/store'
import { HOME_TABS, JOB_CENTER_PATH, legacyJobCenterLocation } from '@/utils/jms/opsWorkspace'

const ACTIVE_MENU = JOB_CENTER_PATH

// A page of a workspace. `tab` is the workspace tab it belongs to; `tabRoot` marks the
// page a tab opens, whose heading the workspace header replaces.
function page(path, name, component, { title, permissions, tab, tabRoot, teamOnly } = {}) {
  return {
    path,
    name,
    component,
    hidden: true,
    meta: {
      title,
      permissions,
      activeMenu: ACTIVE_MENU,
      opsTab: tab || '',
      opsTabRoot: Boolean(tabRoot),
      opsTeamOnly: Boolean(teamOnly)
    }
  }
}

function homeTab(path, name, tab) {
  return {
    path,
    name,
    hidden: true,
    redirect: (to) => ({ path: JOB_CENTER_PATH, query: { ...to.query, tab } }),
    meta: { permissions: [] }
  }
}

const workspacePages = [
  page('', 'OpsWorkspaceOverview', () => import('@/views/ops/Overview/index.vue'), {
    title: i18n.t('Overview'),
    permissions: [],
    tab: 'overview',
    tabRoot: true
  }),
  page('quick-job', 'QuickAdhoc', () => import('@/views/ops/Adhoc/QuickJob'), {
    title: i18n.t('QuickJob'),
    permissions: ['ops.view_job', 'ops.add_job', 'ops.add_jobexecution']
  }),
  page('file-transfer', 'OpsFileTransfer', () => import('@/views/ops/File/index'), {
    title: i18n.t('FileTransfer'),
    permissions: ['rbac.view_filemanager']
  }),
  page('job', 'JobManagement', () => import('@/views/ops/Job'), {
    title: i18n.t('JobManagement'),
    permissions: ['ops.view_job'],
    tab: 'job',
    tabRoot: true
  }),
  page('job/create', 'JobCreate', () => import('@/views/ops/Job/JobUpdateCreate'), {
    title: i18n.t('JobCreate'),
    permissions: ['ops.add_job'],
    tab: 'job'
  }),
  page('job/:id/update', 'JobUpdate', () => import('@/views/ops/Job/JobUpdateCreate'), {
    title: i18n.t('JobUpdate'),
    permissions: ['ops.change_job'],
    tab: 'job'
  }),
  page('job/:id', 'JobDetail', () => import('@/views/ops/Job/JobDetail'), {
    title: i18n.t('JobDetail'),
    permissions: ['ops.view_job'],
    tab: 'job'
  }),
  page('templates', 'Template', () => import('@/views/ops/Template'), {
    title: i18n.t('TemplateManagement'),
    permissions: ['ops.view_adhoc|ops.view_playbook'],
    tab: 'templates',
    tabRoot: true
  }),
  page(
    'command/create',
    'AdhocCreate',
    () => import('@/views/ops/Template/Adhoc/AdhocUpdateCreate'),
    { title: i18n.t('AdhocUpdate'), permissions: ['ops.add_adhoc'], tab: 'templates' }
  ),
  page(
    'command/:id/update',
    'AdhocUpdate',
    () => import('@/views/ops/Template/Adhoc/AdhocUpdateCreate'),
    { title: i18n.t('AdhocUpdate'), permissions: ['ops.change_adhoc'], tab: 'templates' }
  ),
  page('command/:id', 'AdhocDetail', () => import('@/views/ops/Template/Adhoc/AdhocDetail'), {
    title: i18n.t('AdhocDetail'),
    permissions: ['ops.view_adhoc'],
    tab: 'templates'
  }),
  page(
    'playbook/create',
    'PlaybookCreate',
    () => import('@/views/ops/Template/Playbook/PlaybookCreateUpdate'),
    { title: i18n.t('CreatePlaybook'), permissions: ['ops.add_playbook'], tab: 'templates' }
  ),
  page(
    'playbook/:id/update',
    'PlaybookUpdate',
    () => import('@/views/ops/Template/Playbook/PlaybookCreateUpdate'),
    { title: i18n.t('PlaybookUpdate'), permissions: ['ops.change_playbook'], tab: 'templates' }
  ),
  page(
    'playbook/:id',
    'PlaybookDetail',
    () => import('@/views/ops/Template/Playbook/PlaybookDetail'),
    { title: i18n.t('PlaybookDetail'), permissions: ['ops.view_playbook'], tab: 'templates' }
  ),
  page('executions', 'Execution', () => import('@/views/ops/Execution'), {
    title: i18n.t('ExecutionHistory'),
    permissions: ['ops.view_jobexecution'],
    tab: 'executions',
    tabRoot: true
  }),
  page('executions/:id', 'ExecutionDetail', () => import('@/views/ops/Execution/ExecutionDetail'), {
    title: i18n.t('ExecutionDetail'),
    permissions: ['ops.view_jobexecution'],
    tab: 'executions'
  }),
  page('pool', 'OpsWorkspacePool', () => import('@/views/ops/Workspace/Pool.vue'), {
    title: i18n.t('OpsWorkspace.AssetPool'),
    permissions: [],
    tab: 'pool',
    tabRoot: true,
    teamOnly: true
  }),
  page('members', 'OpsWorkspaceMembers', () => import('@/views/ops/Workspace/Members.vue'), {
    title: i18n.t('Members'),
    permissions: [],
    tab: 'members',
    tabRoot: true,
    teamOnly: true
  }),
  page('settings', 'OpsWorkspaceSettings', () => import('@/views/ops/Workspace/index.vue'), {
    title: i18n.t('OpsWorkspace.Settings'),
    permissions: [],
    tab: 'settings',
    tabRoot: true
  })
]

// The job center: the home lists the user's workspaces, the template market and the
// asset approvals; each workspace has its own pages under `w/:workspaceId/`.
export default {
  path: JOB_CENTER_PATH,
  component: empty,
  name: 'JobCenter',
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
      path: '',
      name: 'JobCenterHome',
      component: () => import('@/views/ops/Home/index.vue'),
      meta: {
        title: i18n.t('JobCenter'),
        icon: 'nav-tasks',
        permissions: [],
        activeMenu: ACTIVE_MENU
      }
    },
    homeTab('library', 'OpsLibrary', HOME_TABS.library),
    homeTab('approvals', 'OpsAssetApprovals', HOME_TABS.approvals),
    {
      // Switching organizations strips ids from the URL; a workspace belongs to one organization.
      path: 'w',
      hidden: true,
      redirect: JOB_CENTER_PATH,
      meta: { permissions: [] }
    },
    {
      // The real id of a personal or team workspace, or `personal` for the user's own.
      path: 'w/:workspaceId([0-9a-fA-F-]{36}|personal)',
      component: () => import('@/views/ops/Workspace/WorkspaceShell.vue'),
      hidden: true,
      meta: { permissions: [], activeMenu: ACTIVE_MENU },
      children: workspacePages
    },
    {
      // Pages of the job center before workspaces had their own URLs.
      path: ':legacy(adhoc|job|templates|command|playbook|executions|workspace)/:rest(.*)*',
      hidden: true,
      redirect: legacyJobCenterLocation,
      meta: { permissions: [] }
    }
  ]
}
