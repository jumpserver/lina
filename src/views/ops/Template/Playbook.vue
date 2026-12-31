<template>
  <div>
    <GenericListTable
      ref="list"
      :create-drawer="createDrawer"
      :create-drawer-title="$t('PlaybookProjectCreate')"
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
      :resource-type="publishing.model"
      :resource="publishing"
      @close="publishing = null"
      @done="publishing = null"
    />
  </div>
</template>

<script>
import { createSourceIdCache } from '@/api/common'
import GenericListTable from '@/components/Table/DrawerListTable'
import UploadDialog from '@/views/ops/Template/Playbook/UploadDialog'
import { createJobAction } from './libraryActions'
import { ActionsFormatter } from '@/components/Table/TableFormatters'
import { revisionColumnMeta } from '@/views/ops/Revision/columns'
import LibraryItemDialog from '@/views/ops/Library/LibraryItemDialog.vue'
import GitSyncCell from '@/views/ops/Template/Playbook/components/GitSyncCell.vue'
import { h } from 'vue'

export default {
  components: {
    UploadDialog,
    GenericListTable,
    LibraryItemDialog
  },
  data() {
    // Templates belong to the workspace: its editors manage them.
    const canCreate = this.can('add', 'project')
    const canCreateScript = this.can('add', 'script')
    const bulk = this.can('delete', 'project') || this.can('delete', 'script')
    return {
      createDrawer: () => import('./ProjectEditor.vue'),
      detailDrawer: () => import('@/views/ops/Template/Playbook/PlaybookDetail/index.vue'),
      publishing: null,
      uploadDialogVisible: false,
      tableConfig: {
        url: '/api/v1/ops/projects/catalog/',
        hasSelection: bulk,
        canSelect: (row) => this.can('delete', row.model),
        columnsShow: {
          min: ['name', 'actions'],
          default: [
            'name',
            'kind',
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
        columnsExclude: ['model', 'has_unpublished_changes', 'sync_error'],
        columnsMeta: {
          latest_revision: revisionColumnMeta(this),
          kind: {
            label: this.$t('Type'),
            width: '110px',
            formatter: (row) =>
              (row.kind?.value ?? row.kind) === 'script' ? this.$t('Script') : this.$t('Playbook')
          },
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
              getRoute: ({ row }) => (row.model === 'script' ? 'AdhocDetail' : 'PlaybookDetail')
            }
          },
          actions: {
            formatter: ActionsFormatter,
            formatterArgs: {
              hasUpdate: true,
              canUpdate: ({ row }) => this.can('change', row.model),
              onUpdate: ({ row }) =>
                this.$refs.list.onUpdate({
                  row,
                  route: {
                    name: row.model === 'script' ? 'AdhocUpdate' : 'PlaybookUpdate',
                    params: { id: row.id }
                  }
                }),
              hasDelete: true,
              canDelete: ({ row }) => this.can('delete', row.model),
              performDelete: ({ row }) =>
                this.$axios.delete('/api/v1/ops/' + row.model + 's/' + row.id + '/'),
              hasClone: true,
              canClone: ({ row }) => this.can('add', row.model),
              extraActions: [
                createJobAction(this, 'playbook'),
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
        hasCreate: canCreate || canCreateScript,
        canCreate: canCreate || canCreateScript,
        hasBulkDelete: bulk,
        canBulkDelete: bulk,
        performBulkDelete: this.deleteSelected,
        createRoute: canCreate ? 'PlaybookCreate' : 'AdhocCreate',
        hasRefresh: true,
        hasExport: false,
        hasImport: false,
        hasMoreActions: true,
        moreCreates: canCreate
          ? {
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
                  title: this.$t('PlaybookProjectCreate'),
                  has: canCreate
                },
                {
                  name: 'upload',
                  title: this.$t('OpsGitProject.ImportZip'),
                  has: canCreate
                }
              ]
            }
          : null
      }
    }
  },
  methods: {
    can(action, model) {
      return (
        this.$store.getters['opsWorkspace/perms'].edit &&
        this.$hasPerm('ops.' + action + '_' + model)
      )
    },
    async deleteSelected(selected) {
      const workspace = this.$store.getters['opsWorkspace/current']?.id
      for (const model of ['project', 'script']) {
        const ids = selected
          .filter((row) => row.model === model && this.can('delete', model))
          .map((row) => row.id)
        if (!ids.length) continue
        const { spm } = await createSourceIdCache(ids)
        if (!spm || workspace !== this.$store.getters['opsWorkspace/current']?.id) {
          throw new Error(this.$t('BulkDeleteErrorMsg'))
        }
        await this.$axios.delete('/api/v1/ops/' + model + 's/?spm=' + encodeURIComponent(spm))
      }
    },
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
