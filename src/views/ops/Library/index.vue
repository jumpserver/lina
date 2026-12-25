<template>
  <Page :help-tip="$t('OpsLibrary.Help')">
    <GenericListTable ref="list" :header-actions="headerActions" :table-config="tableConfig" />
    <LibraryItemPreview
      v-if="previewing"
      :item="previewing"
      :can-copy="canCopy(previewing)"
      @close="previewing = null"
      @copy="openDialog('copy', $event)"
    />
    <LibraryItemDialog
      v-if="dialog"
      :mode="dialog.mode"
      :item="dialog.item"
      @close="dialog = null"
      @done="onDone"
    />
  </Page>
</template>

<script lang="jsx">
import { Page } from '@/layout/components'
import GenericListTable from '@/layout/components/GenericListTable'
import { copiedTemplateRoute, copyPermissions, copyTargets, LIBRARY_URL } from './library'
import LibraryItemDialog from './LibraryItemDialog.vue'
import LibraryItemPreview from './LibraryItemPreview.vue'

/**
 * The template market of the job console: published revisions of scripts, playbook
 * projects and job templates, published by system administrators and shared by every
 * organization. Users copy them into a workspace where they have the edit role.
 */
export default {
  name: 'OpsLibrary',
  components: { GenericListTable, LibraryItemDialog, LibraryItemPreview, Page },
  data() {
    const vm = this
    const canChange = this.$hasPerm('ops.change_libraryitem')
    const canDelete = this.$hasPerm('ops.delete_libraryitem')
    return {
      previewing: null,
      dialog: null,
      tableConfig: {
        url: LIBRARY_URL,
        permissions: { app: 'ops', resource: 'libraryitem' },
        columns: [
          'name',
          'resource_type',
          'comment',
          'publisher',
          'copies',
          'date_created',
          'actions'
        ],
        columnsShow: {
          min: ['name', 'actions'],
          default: [
            'name',
            'resource_type',
            'comment',
            'publisher',
            'copies',
            'date_created',
            'actions'
          ]
        },
        columnsMeta: {
          name: {
            formatter: (row) => (
              <el-link type="primary" underline="never" onClick={() => vm.preview(row)}>
                {row.name}
              </el-link>
            )
          },
          resource_type: {
            width: '120px',
            formatter: (row) => <span>{row.resource_type?.label || '-'}</span>
          },
          comment: { minWidth: '200px', showOverflowTooltip: true },
          publisher: {
            label: this.$t('OpsLibrary.Publisher'),
            width: '140px',
            formatter: (row) => <span>{row.publisher?.name || row.created_by || '-'}</span>
          },
          copies: { label: this.$t('OpsLibrary.Copies'), width: '100px' },
          actions: {
            formatterArgs: {
              hasClone: false,
              hasUpdate: true,
              canUpdate: canChange,
              onUpdate: ({ row }) => vm.openDialog('edit', row),
              hasDelete: true,
              canDelete,
              extraActions: [
                {
                  name: 'copy',
                  title: this.$t('OpsLibrary.CopyToWorkspace'),
                  type: 'primary',
                  can: ({ row }) => vm.canCopy(row) || this.$t('OpsLibrary.CopyNotAllowed'),
                  callback: ({ row }) => vm.openDialog('copy', row)
                },
                {
                  name: 'preview',
                  title: this.$t('Preview'),
                  callback: ({ row }) => vm.preview(row)
                }
              ]
            }
          }
        }
      },
      headerActions: {
        hasCreate: false,
        hasBulkDelete: false,
        hasMoreActions: false,
        hasImport: false,
        hasExport: false,
        hasRefresh: true
      }
    }
  },
  async mounted() {
    const id = this.$route.query.preview
    if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id)) return
    this.preview(await this.$axios.get(LIBRARY_URL + id + '/'))
  },
  methods: {
    canCopy(item) {
      // Copies need the edit role in the target workspace.
      const workspaces = this.$store.getters['opsWorkspace/workspaces']
      return copyTargets(workspaces).length > 0 && this.$hasPerm(copyPermissions(item))
    },
    preview(item) {
      this.previewing = item
    },
    openDialog(mode, item) {
      this.previewing = null
      this.dialog = { mode, item }
    },
    reloadTable() {
      this.$refs.list?.reloadTable?.()
    },
    onDone(result, workspace) {
      const mode = this.dialog?.mode
      this.dialog = null
      if (mode === 'copy') {
        // Open the copy in the workspace it was copied into.
        const route = copiedTemplateRoute(result, workspace)
        if (route) this.$router.push(route)
        return
      }
      this.reloadTable()
    }
  }
}
</script>
