<template>
  <div>
    <GenericListTable
      :create-drawer="createDrawer"
      :create-drawer-title="$t('ScriptCreate')"
      :detail-drawer="detailDrawer"
      :header-actions="headerActions"
      :table-config="tableConfig"
    />
    <LibraryItemDialog
      v-if="publishing"
      mode="publish"
      resource-type="script"
      :resource="publishing"
      @close="publishing = null"
      @done="publishing = null"
    />
  </div>
</template>

<script>
import GenericListTable from '@/components/Table/DrawerListTable'
import { createJobAction } from './libraryActions'
import { ActionsFormatter } from '@/components/Table/TableFormatters'
import { revisionColumnMeta } from '@/views/ops/Revision/columns'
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
        url: '/api/v1/ops/scripts/',
        columnsShow: {
          min: ['name', 'actions'],
          default: [
            'name',
            'module',
            'args',
            'latest_revision',
            'comment',
            'date_created',
            'actions',
            'created_by'
          ]
        },
        // The published version column says whether the draft has unpublished changes.
        columnsExclude: ['has_unpublished_changes'],
        columnsMeta: {
          latest_revision: revisionColumnMeta(this),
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
              canUpdate: this.$hasPerm('ops.change_script') && canEdit,
              updateRoute: 'AdhocUpdate',
              hasDelete: true,
              canDelete: this.$hasPerm('ops.delete_script') && canEdit,
              hasClone: true,
              canClone: this.$hasPerm('ops.add_script') && canEdit,
              cloneRoute: 'AdhocCreate',
              extraActions: [
                createJobAction(this, 'script'),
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
