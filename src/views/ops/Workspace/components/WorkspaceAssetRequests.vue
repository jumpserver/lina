<template>
  <div>
    <GenericListTable ref="list" :header-actions="headerActions" :table-config="tableConfig" />
    <WorkspaceAssetRequestDialog
      v-if="showRequestDialog"
      v-model:visible="showRequestDialog"
      :workspace="workspace"
      @submitted="reloadTable"
    />
  </div>
</template>

<script lang="jsx">
import { ElMessageBox } from 'element-plus'
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import GenericListTable from '@/layout/components/GenericListTable'
import { formatLabels } from './assetPool'
import WorkspaceAssetRequestDialog from './WorkspaceAssetRequestDialog.vue'

const STATUS_TYPES = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
  canceled: 'info'
}

// Asset requests of a team workspace. By default only the current user's own requests.
export default {
  name: 'WorkspaceAssetRequests',
  components: { GenericListTable, WorkspaceAssetRequestDialog },
  props: {
    workspace: { type: Object, required: true },
    canRequest: { type: Boolean, default: false },
    mineOnly: { type: Boolean, default: true }
  },
  data() {
    const vm = this
    const neverExpires = this.$t('OpsWorkspace.NeverExpires')
    const userId = this.$store.state.users.profile.id
    const query = new URLSearchParams({ workspace: this.workspace.id })
    if (this.mineOnly) query.set('applicant', userId)
    return {
      showRequestDialog: false,
      tableConfig: {
        url: `/api/v1/ops/workspace-asset-requests/?${query}`,
        columns: [
          'assets',
          'accounts',
          'actions_display',
          'date_expired',
          'reason',
          'status',
          'processed',
          'process_comment',
          'applicant_display',
          'date_created',
          'actions'
        ],
        columnsShow: {
          min: ['assets', 'status', 'actions'],
          default: [
            'assets',
            'accounts',
            'actions_display',
            'reason',
            'status',
            'processed',
            'date_created',
            'actions'
          ]
        },
        columnsMeta: {
          assets: {
            minWidth: '200px',
            formatter: (row) => {
              const names = (row.assets || []).map((asset) => asset.name)
              return <span title={names.join(', ')}>{names.join(', ') || '-'}</span>
            }
          },
          accounts: {
            minWidth: '120px',
            formatter: (row) => <span>{(row.accounts || []).join(', ') || '-'}</span>
          },
          actions_display: {
            label: this.$t('Action'),
            width: '160px',
            formatter: (row) => <span>{formatLabels(row.actions) || '-'}</span>
          },
          date_expired: {
            width: '160px',
            formatter: (row) => (
              <span>{row.date_expired ? toSafeLocalDateStr(row.date_expired) : neverExpires}</span>
            )
          },
          reason: { minWidth: '160px', showOverflowTooltip: true },
          status: {
            width: '100px',
            formatter: (row) => (
              <el-tag
                type={STATUS_TYPES[row.status?.value] || 'info'}
                size="small"
                disable-transitions
              >
                {row.status?.label}
              </el-tag>
            )
          },
          processed: {
            label: this.$t('OpsWorkspace.ProcessedBy'),
            width: '140px',
            formatter: (row) => (
              <span>{row.processed_rule?.name || row.processed_by?.name || '-'}</span>
            )
          },
          actions: {
            formatterArgs: {
              hasUpdate: false,
              hasClone: false,
              hasDelete: false,
              extraActions: [
                {
                  name: 'cancel',
                  title: this.$t('OpsWorkspace.CancelRequest'),
                  type: 'danger',
                  can: ({ row }) => row.status?.value === 'pending' && row.applicant?.id === userId,
                  callback: ({ row }) => vm.cancelRequest(row)
                }
              ]
            }
          }
        }
      },
      headerActions: {
        hasCreate: this.canRequest,
        canCreate: this.canRequest,
        createTitle: this.$t('OpsWorkspace.RequestAssets'),
        onCreate: () => {
          vm.showRequestDialog = true
        },
        hasBulkDelete: false,
        hasMoreActions: false,
        hasImport: false,
        hasExport: false
      }
    }
  },
  methods: {
    reloadTable() {
      this.$refs.list?.reloadTable?.()
    },
    async cancelRequest(row) {
      try {
        await ElMessageBox.confirm(
          this.$t('OpsWorkspace.CancelRequestConfirm'),
          this.$t('Warning'),
          {
            type: 'warning',
            confirmButtonText: this.$t('Confirm'),
            cancelButtonText: this.$t('Cancel')
          }
        )
      } catch {
        return
      }
      await this.$axios.post(`/api/v1/ops/workspace-asset-requests/${row.id}/cancel/`)
      this.$message.success(this.$t('OpsWorkspace.RequestCanceled'))
      this.reloadTable()
    }
  }
}
</script>
