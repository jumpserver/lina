import i18n from '@/i18n/i18n'
import empty from '@/layout/empty'
import { createViewSetRoutes } from '../viewset'

// Administration of job center team workspaces in the current organization.
export default [
  {
    path: 'workspaces',
    component: empty,
    redirect: {
      name: 'TeamWorkspaceList'
    },
    meta: {
      title: i18n.t('OpsWorkspace.TeamWorkspaces'),
      app: 'workspaces',
      resource: 'workspace',
      icon: 'nav-user-group'
    },
    children: createViewSetRoutes({
      name: 'TeamWorkspace',
      list: () => import('@/views/ops/WorkspaceAdmin/WorkspaceList.vue'),
      form: () => import('@/views/ops/WorkspaceAdmin/WorkspaceCreateUpdate.vue'),
      detail: () => import('@/views/ops/WorkspaceAdmin/WorkspaceDetail/index.vue'),
      meta: {
        list: { title: i18n.t('OpsWorkspace.TeamWorkspaces') },
        create: { title: i18n.t('OpsWorkspace.CreateTeam') },
        update: { title: i18n.t('OpsWorkspace.Edit') },
        detail: { title: i18n.t('OpsWorkspace.Detail') }
      }
    })
  },
  {
    path: 'workspace-asset-requests',
    component: empty,
    redirect: {
      name: 'WorkspaceAssetRequestList'
    },
    meta: {
      title: i18n.t('OpsWorkspace.AssetRequests'),
      app: 'workspaces',
      resource: 'workspaceassetrequest',
      icon: 'nav-clipboard'
    },
    children: createViewSetRoutes({
      name: 'WorkspaceAssetRequest',
      list: () => import('@/views/ops/WorkspaceAdmin/AssetRequestList.vue'),
      meta: {
        list: {
          title: i18n.t('OpsWorkspace.AssetRequests'),
          permissions: [
            'workspaces.view_workspaceassetrequest|workspaces.approve_workspaceassetrequest'
          ]
        }
      }
    })
  },
  {
    path: 'workspace-asset-auto-approval-rules',
    component: empty,
    redirect: {
      name: 'WorkspaceAutoApprovalRuleList'
    },
    meta: {
      title: i18n.t('OpsWorkspace.AutoApprovalRules'),
      app: 'workspaces',
      resource: 'workspaceassetautoapprovalrule',
      icon: 'nav-user-check'
    },
    children: createViewSetRoutes({
      name: 'WorkspaceAutoApprovalRule',
      list: () => import('@/views/ops/WorkspaceAdmin/AutoApprovalRuleList.vue'),
      form: () => import('@/views/ops/WorkspaceAdmin/AutoApprovalRuleCreateUpdate.vue'),
      meta: {
        list: { title: i18n.t('OpsWorkspace.AutoApprovalRules') },
        create: { title: i18n.t('OpsWorkspace.CreateAutoApprovalRule') },
        update: { title: i18n.t('OpsWorkspace.UpdateAutoApprovalRule') }
      }
    })
  }
]
