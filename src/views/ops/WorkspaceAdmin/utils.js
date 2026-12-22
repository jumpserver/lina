// Display helpers for the workspace administration pages.

export const WORKSPACES_URL = '/api/v1/ops/workspaces/'

export function workspaceUrl(id) {
  return `${WORKSPACES_URL}${id}/`
}

// Without approvers, organization administrators approve asset requests.
export function formatApprovers(vm, workspace) {
  const approvers = workspace?.asset_approvers || []
  if (!approvers.length) return vm.$t('OpsWorkspace.OrgAdminsApprove')
  return approvers.map((user) => user.name || user.username).join(', ')
}

// Console requests name the workspace explicitly, never the workbench selection.
export const ADMIN_REQUEST = Object.freeze({ workspace: false })
