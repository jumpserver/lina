// Display helpers for the workspace administration pages.
import { formatUserNames } from '@/views/ops/Workspace/components/assetPool'

export const WORKSPACES_URL = '/api/v1/workspaces/workspaces/'

export function workspaceUrl(id) {
  return `${WORKSPACES_URL}${id}/`
}

// Without approvers, organization administrators approve asset requests.
export function formatApprovers(vm, workspace) {
  return formatUserNames(workspace?.asset_approvers) || vm.$t('OpsWorkspace.OrgAdminsApprove')
}

// Direct user owners; owners through user groups are listed under members.
export function formatOwners(workspace) {
  return formatUserNames(workspace?.owners) || '-'
}

// Console requests name the workspace explicitly, never the workbench selection.
export const ADMIN_REQUEST = Object.freeze({ workspace: false })
