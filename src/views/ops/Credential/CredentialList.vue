<template>
  <div>
    <GenericListTable
      :create-drawer="createDrawer"
      :create-drawer-title="$t('OpsCredential.Create')"
      :detail-drawer="detailDrawer"
      :header-actions="headerActions"
      :table-config="tableConfig"
    />
  </div>
</template>

<script>
import GenericListTable from '@/components/Table/DrawerListTable'
import { ActionsFormatter } from '@/components/Table/TableFormatters'
import { injectorSummary } from '@/utils/jms/credentials'
import { deleteBound } from '@/views/ops/Binding/deleteGuard'

// Secrets job templates of the workspace use, injected into runs; values are write only.
export default {
  components: {
    GenericListTable
  },
  data() {
    const canEdit = this.$store.getters['opsWorkspace/perms'].edit
    return {
      createDrawer: () => import('@/views/ops/Credential/CredentialCreateUpdate.vue'),
      detailDrawer: () => import('@/views/ops/Credential/CredentialDetail/index.vue'),
      tableConfig: {
        url: '/api/v1/ops/credentials/',
        columnsShow: {
          min: ['name', 'actions'],
          default: ['name', 'kind', 'injectors', 'comment', 'created_by', 'date_updated', 'actions']
        },
        columnsExclude: ['used_by', 'workspace_id', 'inputs', 'clear_inputs', 'inputs_set'],
        columnsMeta: {
          name: {
            formatterArgs: {
              can: true,
              route: 'CredentialDetail'
            }
          },
          injectors: {
            label: this.$t('OpsCredential.Injectors'),
            formatter: (row) => injectorSummary(row.injectors) || '-'
          },
          actions: {
            formatter: ActionsFormatter,
            formatterArgs: {
              hasUpdate: true,
              canUpdate: this.$hasPerm('ops.change_credential') && canEdit,
              updateRoute: 'CredentialUpdate',
              hasDelete: true,
              canDelete: this.$hasPerm('ops.delete_credential') && canEdit,
              // Bound ones cannot be deleted: list the templates using them.
              onDelete: ({ row, reload }) =>
                deleteBound(this, {
                  url: `/api/v1/ops/credentials/${row.id}/`,
                  name: row.name,
                  onDeleted: reload
                }),
              hasClone: false
            }
          }
        }
      },
      headerActions: {
        hasCreate: canEdit && this.$hasPerm('ops.add_credential'),
        hasBulkDelete: canEdit && this.$hasPerm('ops.delete_credential'),
        createRoute: 'CredentialCreate',
        hasRefresh: true,
        hasExport: false,
        hasImport: false,
        hasMoreActions: true
      }
    }
  }
}
</script>
