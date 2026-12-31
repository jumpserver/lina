<template>
  <div>
    <GenericListTable
      :create-drawer="createDrawer"
      :create-drawer-title="$t('OpsInventory.Create')"
      :detail-drawer="detailDrawer"
      :header-actions="headerActions"
      :table-config="tableConfig"
    />
  </div>
</template>

<script>
import GenericListTable from '@/components/Table/DrawerListTable'
import { ActionsFormatter } from '@/components/Table/TableFormatters'
import { deleteBound } from '@/views/ops/Binding/deleteGuard'
import { revisionColumnMeta } from '@/views/ops/Revision/columns'

// Targets shared by job templates of the workspace: groups of hosts and their vars.
export default {
  components: {
    GenericListTable
  },
  data() {
    const canEdit = this.$store.getters['opsWorkspace/perms'].edit
    return {
      createDrawer: () => import('@/views/ops/Inventory/InventoryCreateUpdate.vue'),
      detailDrawer: () => import('@/views/ops/Inventory/InventoryDetail/index.vue'),
      tableConfig: {
        url: '/api/v1/ops/inventories/',
        // "inventories" doesn't singularize by dropping the trailing "s"
        permissions: { app: 'ops', resource: 'inventory' },
        columnsShow: {
          min: ['name', 'actions'],
          default: ['name', 'summary', 'latest_revision', 'comment', 'date_updated', 'actions']
        },
        columnsExclude: [
          'definition',
          'variable_sets',
          'credentials',
          'refs',
          'used_by',
          'workspace_id',
          'has_unpublished_changes'
        ],
        columnsMeta: {
          name: {
            formatterArgs: {
              can: true,
              route: 'InventoryDetail'
            }
          },
          summary: {
            label: this.$t('OpsInventory.Contents'),
            formatter: (row) => this.summaryText(row.summary)
          },
          latest_revision: revisionColumnMeta(this),
          actions: {
            formatter: ActionsFormatter,
            formatterArgs: {
              hasUpdate: true,
              canUpdate: this.$hasPerm('ops.change_inventory') && canEdit,
              updateRoute: 'InventoryUpdate',
              hasDelete: true,
              canDelete: this.$hasPerm('ops.delete_inventory') && canEdit,
              // Inventories templates use cannot be deleted: list the templates.
              onDelete: ({ row, reload }) =>
                deleteBound(this, {
                  url: `/api/v1/ops/inventories/${row.id}/`,
                  name: row.name,
                  onDeleted: reload
                }),
              hasClone: true,
              canClone: this.$hasPerm('ops.add_inventory') && canEdit,
              cloneRoute: 'InventoryCreate'
            }
          }
        }
      },
      headerActions: {
        hasCreate: canEdit && this.$hasPerm('ops.add_inventory'),
        hasBulkDelete: canEdit && this.$hasPerm('ops.delete_inventory'),
        createRoute: 'InventoryCreate',
        hasRefresh: true,
        hasExport: false,
        hasImport: false,
        hasMoreActions: true
      }
    }
  },
  methods: {
    summaryText(summary) {
      if (!summary) return '-'
      const parts = []
      if (summary.groups) parts.push(this.$t('OpsInventory.GroupsCount', { count: summary.groups }))
      if (summary.assets) parts.push(this.$t('OpsInventory.AssetsCount', { count: summary.assets }))
      if (summary.nodes) parts.push(this.$t('OpsInventory.NodesCount', { count: summary.nodes }))
      if (summary.selectors) {
        parts.push(this.$t('OpsInventory.SelectorsCount', { count: summary.selectors }))
      }
      if (summary.vars) parts.push(this.$t('OpsInventory.VarsCount', { count: summary.vars }))
      return parts.join(' · ') || '-'
    }
  }
}
</script>
