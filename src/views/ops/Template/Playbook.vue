<template>
  <Page>
    <GenericListTable
      ref="list"
      :create-drawer="createDrawer"
      :detail-drawer="detailDrawer"
      :header-actions="headerActions"
      :table-config="tableConfig"
    />
    <UploadDialog
      v-if="uploadDialogVisible"
      v-model:visible="uploadDialogVisible"
      @completed="refreshTable"
    />
    <LibraryItemDialog
      v-if="publishing"
      mode="publish"
      resource-type="playbook"
      :resource="publishing"
      @close="publishing = null"
      @done="publishing = null"
    />
  </Page>
</template>

<script>
import GenericListTable from '@/components/Table/DrawerListTable'
import { Page } from '@/layout/components'
import UploadDialog from '@/views/ops/Template/Playbook/UploadDialog'
import { ActionsFormatter } from '@/components/Table/TableFormatters'
import { revisionColumnMeta } from '@/views/ops/Revision/columns'
import LibraryItemDialog from '@/views/ops/Library/LibraryItemDialog.vue'
import GitSyncCell from '@/views/ops/Template/Playbook/components/GitSyncCell.vue'
import { h } from 'vue'

export default {
  components: {
    Page,
    UploadDialog,
    GenericListTable,
    LibraryItemDialog
  },
  data() {
    // Templates belong to the workspace: its editors manage them.
    const canEdit = this.$store.getters['opsWorkspace/perms'].edit
    return {
      createDrawer: () => import('@/views/ops/Template/Playbook/PlaybookCreateUpdate.vue'),
      detailDrawer: () => import('@/views/ops/Template/Playbook/PlaybookDetail/index.vue'),
      createDialogVisible: false,
      publishing: null,
      uploadDialogVisible: false,
      tableConfig: {
        url: '/api/v1/ops/projects/',
        columnsShow: {
          min: ['name', 'actions'],
          default: [
            'name',
            'source_type',
            'sync_status',
            'latest_revision',
            'comment',
            'date_created',
            'actions',
            'created_by'
          ]
        },
        // The published version column says whether the draft has unpublished changes.
        // Host keys and sync errors show on the detail page.
        columnsExclude: ['has_unpublished_changes', 'git_host_key_fingerprints', 'sync_error'],
        columnsMeta: {
          latest_revision: revisionColumnMeta(this),
          source_type: {
            width: '110px',
            formatter: (row) => h('span', row.source_type?.label || '-')
          },
          // Git projects only; a running sync refreshes its row.
          sync_status: {
            width: '120px',
            formatter: (row) => h(GitSyncCell, { row })
          },
          name: {
            formatterArgs: {
              can: true,
              route: 'PlaybookDetail'
            }
          },
          actions: {
            formatter: ActionsFormatter,
            formatterArgs: {
              hasUpdate: true,
              canUpdate: this.$hasPerm('ops.change_project') && canEdit,
              updateRoute: 'PlaybookUpdate',
              hasDelete: true,
              canDelete: this.$hasPerm('ops.delete_project') && canEdit,
              hasClone: true,
              canClone: this.$hasPerm('ops.add_project') && canEdit,
              cloneRoute: 'PlaybookCreate',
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
        createRoute: 'PlaybookCreate',
        hasRefresh: true,
        hasExport: false,
        hasImport: false,
        hasMoreActions: true,
        moreCreates: {
          callback: (item) => {
            switch (item.name) {
              case 'create':
                this.handleCreate()
                break
              case 'upload':
                this.uploadDialogVisible = true
                break
            }
          },
          dropdown: [
            {
              name: 'create',
              title: this.$t('Create') + ' playbook',
              has: canEdit
            },
            {
              name: 'upload',
              title: this.$t('Upload') + ' playbook',
              has: canEdit
            }
          ]
        }
      }
    }
  },
  methods: {
    refreshTable() {
      this.$refs.list.$refs.ListTable.reloadTable()
    },
    handleCreate() {
      this.$refs.list.onCreate()
    }
  }
}
</script>

<style></style>
