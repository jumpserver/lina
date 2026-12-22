<template>
  <div>
    <GenericListTable ref="list" :header-actions="headerActions" :table-config="tableConfig" />
    <WorkspaceAssetRequestDialog
      v-if="showRequestDialog && workspace"
      v-model:visible="showRequestDialog"
      :workspace="workspace"
      @submitted="reloadTable"
    />
    <WorkspaceAssetRequestProcessDialog
      v-if="processing"
      :action="processing.action"
      :request="processing.request"
      @close="processing = null"
      @processed="onProcessed"
    />
  </div>
</template>

<script lang="jsx">
import { ElMessageBox } from 'element-plus'
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import GenericListTable from '@/layout/components/GenericListTable'
import { assetRequestsUrl } from '@/utils/jms/opsWorkspace'
import { formatLabels } from './assetPool'
import WorkspaceAssetRequestDialog from './WorkspaceAssetRequestDialog.vue'
import WorkspaceAssetRequestProcessDialog from './WorkspaceAssetRequestProcessDialog.vue'

const STATUS_TYPES = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
  canceled: 'info'
}

/**
 * Asset requests of a team workspace, or of every workspace without one.
 * By default only the current user's own requests; `status` filters, e.g. `pending`,
 * and `approvable` lists the pending requests the current user may approve.
 * Approve and reject follow `can_approve` of each request.
 */
export default {
  name: 'WorkspaceAssetRequests',
  components: { GenericListTable, WorkspaceAssetRequestDialog, WorkspaceAssetRequestProcessDialog },
  props: {
    workspace: { type: Object, default: null },
    canRequest: { type: Boolean, default: false },
    mineOnly: { type: Boolean, default: true },
    status: { type: String, default: '' },
    approvable: { type: Boolean, default: false }
  },
  emits: ['processed'],
  data() {
    const vm = this
    const neverExpires = this.$t('OpsWorkspace.NeverExpires')
    const userId = this.$store.state.users.profile.id
    const isPending = (row) => row.status?.value === 'pending'
    const canProcess = ({ row }) => Boolean(row.can_approve)
    return {
      showRequestDialog: false,
      processing: null,
      tableConfig: {
        url: assetRequestsUrl({
          workspaceId: this.workspace?.id,
          applicantId: this.mineOnly ? userId : '',
          status: this.status,
          approvable: this.approvable
        }),
        permissions: { app: 'workspaces', resource: 'workspaceassetrequest' },
        columns: [
          'workspace',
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
            ...(this.workspace ? [] : ['workspace']),
            ...(this.mineOnly ? [] : ['applicant_display']),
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
          workspace: {
            label: this.$t('Workspace'),
            minWidth: '140px',
            formatter: (row) => <span>{row.workspace?.name || '-'}</span>
          },
          applicant_display: { label: this.$t('Applicant'), minWidth: '140px' },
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
                  name: 'approve',
                  title: this.$t('OpsWorkspace.Approve'),
                  type: 'primary',
                  has: canProcess,
                  callback: ({ row }) => vm.process('approve', row)
                },
                {
                  name: 'reject',
                  title: this.$t('Reject'),
                  type: 'danger',
                  has: canProcess,
                  callback: ({ row }) => vm.process('reject', row)
                },
                {
                  name: 'cancel',
                  title: this.$t('OpsWorkspace.CancelRequest'),
                  type: 'danger',
                  has: ({ row }) => isPending(row) && row.applicant?.id === userId,
                  callback: ({ row }) => vm.cancelRequest(row)
                }
              ]
            }
          }
        }
      },
      headerActions: {
        hasCreate: this.canRequest && Boolean(this.workspace),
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
    process(action, request) {
      this.processing = { action, request }
    },
    onProcessed(request) {
      this.processing = null
      this.reloadTable()
      // Keeps the approvals menu entry and count current.
      this.$store.dispatch('opsWorkspace/loadApprovalCount', { force: true })
      this.$emit('processed', request)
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
      await this.$axios.post(`/api/v1/workspaces/asset-requests/${row.id}/cancel/`)
      this.$message.success(this.$t('OpsWorkspace.RequestCanceled'))
      this.reloadTable()
    }
  }
}
</script>
