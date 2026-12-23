<template>
  <Page>
    <GenericListTable
      :create-drawer="createDrawer"
      :detail-drawer="detailDrawer"
      :header-actions="headerActions"
      :table-config="tableConfig"
    />
  </Page>
</template>

<script>
import GenericListTable from '@/components/Table/DrawerListTable'
import { Page } from '@/layout/components'
import { ActionsFormatter } from '@/components/Table/TableFormatters'
import { deleteBound } from '@/views/ops/Binding/deleteGuard'

// Variables shared by job templates of the workspace; templates bind them in order.
export default {
  components: {
    Page,
    GenericListTable
  },
  data() {
    const canEdit = this.$store.getters['opsWorkspace/perms'].edit
    return {
      createDrawer: () => import('@/views/ops/VariableSet/VariableSetCreateUpdate.vue'),
      detailDrawer: () => import('@/views/ops/VariableSet/VariableSetDetail/index.vue'),
      tableConfig: {
        url: '/api/v1/ops/variable-sets/',
        columnsShow: {
          min: ['name', 'actions'],
          default: ['name', 'variables', 'comment', 'created_by', 'date_updated', 'actions']
        },
        columnsExclude: ['used_by', 'workspace_id'],
        columnsMeta: {
          name: {
            formatterArgs: {
              can: true,
              route: 'VariableSetDetail'
            }
          },
          variables: {
            label: this.$t('OpsVariableSet.Variables'),
            formatter: (row) => (row.variables || []).map((item) => item.name).join(', ') || '-'
          },
          actions: {
            formatter: ActionsFormatter,
            formatterArgs: {
              hasUpdate: true,
              canUpdate: this.$hasPerm('ops.change_variableset') && canEdit,
              updateRoute: 'VariableSetUpdate',
              hasDelete: true,
              canDelete: this.$hasPerm('ops.delete_variableset') && canEdit,
              // Bound ones cannot be deleted: list the templates using them.
              onDelete: ({ row, reload }) =>
                deleteBound(this, {
                  url: `/api/v1/ops/variable-sets/${row.id}/`,
                  name: row.name,
                  onDeleted: reload
                }),
              hasClone: false
            }
          }
        }
      },
      headerActions: {
        hasCreate: canEdit && this.$hasPerm('ops.add_variableset'),
        hasBulkDelete: canEdit && this.$hasPerm('ops.delete_variableset'),
        createRoute: 'VariableSetCreate',
        hasRefresh: true,
        hasExport: false,
        hasImport: false,
        hasMoreActions: true
      }
    }
  }
}
</script>
