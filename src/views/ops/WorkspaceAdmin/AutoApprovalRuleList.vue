<template>
  <div>
    <GenericListTable
      :create-drawer="createDrawer"
      :header-actions="headerActions"
      :table-config="tableConfig"
    />
  </div>
</template>

<script lang="jsx">
import GenericListTable from '@/components/Table/DrawerListTable'
import { formatLabels } from '@/views/ops/Workspace/components/assetPool'

// Rules approving asset requests of team workspaces automatically: a tab of the job
// console's asset approvals, for organization administrators.
export default {
  name: 'WorkspaceAutoApprovalRuleList',
  components: { GenericListTable },
  data() {
    return {
      createDrawer: () => import('./AutoApprovalRuleCreateUpdate.vue'),
      tableConfig: {
        url: '/api/v1/workspaces/auto-approval-rules/',
        permissions: { app: 'workspaces', resource: 'workspaceassetautoapprovalrule' },
        columns: [
          'name',
          'priority',
          'workspaces',
          'accounts',
          'actions_display',
          'max_days',
          'is_active',
          'comment',
          'date_created',
          'actions'
        ],
        columnsShow: {
          min: ['name', 'actions'],
          default: [
            'name',
            'priority',
            'workspaces',
            'accounts',
            'actions_display',
            'max_days',
            'is_active',
            'actions'
          ]
        },
        columnsMeta: {
          // There is no detail page: the name opens the form.
          name: { formatter: (row) => <span>{row.name}</span> },
          priority: { width: '100px' },
          workspaces: {
            minWidth: '160px',
            formatter: (row) => {
              const names = (row.workspaces || []).map((item) => item.name).join(', ')
              return <span title={names}>{names || this.$t('OpsWorkspace.AllTeamWorkspaces')}</span>
            }
          },
          accounts: {
            minWidth: '140px',
            formatter: (row) => <span>{(row.accounts || []).join(', ') || '-'}</span>
          },
          actions_display: {
            label: this.$t('Action'),
            width: '160px',
            formatter: (row) => <span>{formatLabels(row.actions) || '-'}</span>
          },
          max_days: {
            width: '140px',
            formatter: (row) => (
              <span>{row.max_days ? row.max_days : this.$t('OpsWorkspace.NeverExpires')}</span>
            )
          },
          is_active: { width: '100px' },
          actions: {
            formatterArgs: {
              updateRoute: 'WorkspaceAutoApprovalRuleUpdate',
              cloneRoute: 'WorkspaceAutoApprovalRuleCreate'
            }
          }
        }
      },
      headerActions: {
        createRoute: 'WorkspaceAutoApprovalRuleCreate',
        hasImport: false,
        hasExport: false,
        canCreate: () =>
          this.$hasPerm('workspaces.add_workspaceassetautoapprovalrule') &&
          !this.$store.getters.currentOrgIsRoot
      }
    }
  }
}
</script>
