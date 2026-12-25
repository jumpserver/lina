<template>
  <div>
    <GenericListTable
      :create-drawer="createDrawer"
      :detail-drawer="detailDrawer"
      :header-actions="headerActions"
      :table-config="tableConfig"
    />
  </div>
</template>

<script lang="jsx">
import GenericListTable from '@/components/Table/DrawerListTable'
import { JOB_CONSOLE_HOME } from '@/utils/jms/opsWorkspace'
import { formatApprovers, formatOwners } from './utils'

// Team workspaces of the current organization, for organization administrators: a tab of
// the job console's workspace list.
export default {
  name: 'TeamWorkspaceList',
  components: { GenericListTable },
  data() {
    const isRoot = this.$store.getters.currentOrgIsRoot
    return {
      createDrawer: () => import('./WorkspaceCreateUpdate.vue'),
      detailDrawer: () => import('./WorkspaceDetail/index.vue'),
      tableConfig: {
        url: '/api/v1/workspaces/workspaces/',
        permissions: { app: 'workspaces', resource: 'workspace' },
        columns: [
          'name',
          'org_name',
          'owners',
          'members_amount',
          'asset_approvers',
          'is_active',
          'comment',
          'created_by',
          'date_created',
          'actions'
        ],
        columnsShow: {
          min: ['name', 'actions'],
          default: [
            'name',
            ...(isRoot ? ['org_name'] : []),
            'owners',
            'members_amount',
            'asset_approvers',
            'is_active',
            'created_by',
            'date_created',
            'actions'
          ]
        },
        columnsMeta: {
          name: {
            formatterArgs: { route: 'TeamWorkspaceDetail' }
          },
          owners: {
            label: this.$t('OpsWorkspace.Owners'),
            minWidth: '160px',
            formatter: (row) => <span title={formatOwners(row)}>{formatOwners(row)}</span>
          },
          members_amount: { width: '100px' },
          asset_approvers: {
            minWidth: '160px',
            formatter: (row) => <span>{formatApprovers(this, row)}</span>
          },
          is_active: { width: '100px' },
          actions: {
            formatterArgs: {
              hasClone: false,
              updateRoute: 'TeamWorkspaceUpdate',
              extraActions: [
                {
                  name: 'enter',
                  title: this.$t('OpsWorkspace.Enter'),
                  type: 'primary',
                  // Workspaces of the global organization belong to other organizations.
                  has: !isRoot,
                  can: ({ row }) => row.is_active,
                  callback: ({ row }) => this.enter(row)
                }
              ]
            }
          }
        }
      },
      headerActions: {
        createRoute: 'TeamWorkspaceCreate',
        createTitle: this.$t('OpsWorkspace.CreateTeam'),
        hasImport: false,
        hasExport: false,
        hasMoreActions: false,
        hasBulkDelete: false
      }
    }
  },
  methods: {
    // Administrators may enter workspaces they are not members of.
    enter(workspace) {
      this.$store.dispatch('opsWorkspace/switchTo', { ref: workspace.id, path: JOB_CONSOLE_HOME })
    }
  }
}
</script>
