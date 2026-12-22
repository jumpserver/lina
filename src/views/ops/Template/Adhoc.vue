<template>
  <div>
    <GenericListTable
      :create-drawer="createDrawer"
      :detail-drawer="detailDrawer"
      :header-actions="headerActions"
      :table-config="tableConfig"
    />
    <LibraryItemDialog
      v-if="publishing"
      mode="publish"
      resource-type="adhoc"
      :resource="publishing"
      @close="publishing = null"
      @done="publishing = null"
    />
  </div>
</template>

<script>
import GenericListTable from '@/components/Table/DrawerListTable'
import { ActionsFormatter } from '@/components/Table/TableFormatters'
import LibraryItemDialog from '@/views/ops/Library/LibraryItemDialog.vue'

export default {
  components: {
    GenericListTable,
    LibraryItemDialog
  },
  data() {
    // Templates belong to the workspace: its editors manage them.
    const canEdit = this.$store.getters['opsWorkspace/perms'].edit
    return {
      publishing: null,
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
              cloneRoute: 'AdhocCreate',
              extraActions: [
                {
                  name: 'publish',
                  title: this.$t('OpsLibrary.Publish'),
                  has: this.$hasPerm('ops.add_libraryitem'),
                  callback: ({ row }) => {
                    this.publishing = row
                  }
                }
              ]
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
