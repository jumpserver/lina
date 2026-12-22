<template>
  <GenericListTable
    :create-drawer="createDrawer"
    :detail-drawer="detailDrawer"
    :header-actions="headerActions"
    :table-config="tableConfig"
  />
</template>

<script>
import GenericListTable from '@/components/Table/DrawerListTable'
import { ActionsFormatter } from '@/components/Table/TableFormatters'

export default {
  components: {
    GenericListTable
  },
  data() {
    // Templates belong to the workspace: its editors manage them.
    const canEdit = this.$store.getters['opsWorkspace/perms'].edit
    return {
      createDrawer: () => import('@/views/ops/Template/Adhoc/AdhocUpdateCreate.vue'),
      detailDrawer: () => import('@/views/ops/Template/Adhoc/AdhocDetail/index.vue'),
      tableConfig: {
        url: '/api/v1/ops/adhocs/',
        columnsShow: {
          min: ['name', 'actions'],
          default: ['name', 'module', 'args', 'comment', 'date_created', 'actions', 'created_by']
        },
        columnsMeta: {
          name: {
            formatterArgs: {
              can: true,
              route: 'AdhocDetail'
            }
          },
          actions: {
            formatter: ActionsFormatter,
            formatterArgs: {
              hasUpdate: true,
              canUpdate: this.$hasPerm('ops.change_adhoc') && canEdit,
              updateRoute: 'AdhocUpdate',
              hasDelete: true,
              canDelete: this.$hasPerm('ops.delete_adhoc') && canEdit,
              hasClone: true,
              canClone: this.$hasPerm('ops.add_adhoc') && canEdit,
              cloneRoute: 'AdhocCreate'
            }
          }
        }
      },
      headerActions: {
        hasCreate: canEdit,
        hasBulkDelete: canEdit,
        createRoute: 'AdhocCreate',
        hasRefresh: true,
        hasExport: false,
        hasImport: false,
        hasMoreActions: true
      }
    }
  }
}
</script>
