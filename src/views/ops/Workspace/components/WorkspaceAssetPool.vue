<template>
  <div>
    <el-alert type="info" :closable="false" class="ops-workspace-pool__intro">
      {{ $t('OpsWorkspace.AssetPoolHelp') }}
    </el-alert>
    <GenericListTable ref="list" :header-actions="headerActions" :table-config="tableConfig" />
    <WorkspaceAssetRequestDialog
      v-if="showRequestDialog"
      v-model:visible="showRequestDialog"
      :workspace="workspace"
      @submitted="onRequested"
    />
  </div>
</template>

<script lang="jsx">
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import GenericListTable from '@/layout/components/GenericListTable'
import { formatGrantTarget, formatLabels } from './assetPool'
import WorkspaceAssetRequestDialog from './WorkspaceAssetRequestDialog.vue'

// Assets granted to a team workspace. Members view it; owners may remove grants.
export default {
  name: 'WorkspaceAssetPool',
  components: { GenericListTable, WorkspaceAssetRequestDialog },
  props: {
    workspace: { type: Object, required: true },
    canManage: { type: Boolean, default: false },
    canRequest: { type: Boolean, default: false }
  },
  emits: ['updated', 'requested'],
  data() {
    const vm = this
    const neverExpires = this.$t('OpsWorkspace.NeverExpires')
    const canRemove = this.canManage || this.$hasPerm('ops.delete_workspaceassetgrant')
    return {
      showRequestDialog: false,
      tableConfig: {
        url: `/api/v1/ops/workspace-asset-grants/?workspace=${this.workspace.id}`,
        columns: [
          'target',
          'accounts',
          'actions_display',
          'origin',
          'approved',
          'date_expired',
          'is_effective',
          'comment',
          'date_created',
          'actions'
        ],
        columnsShow: {
          min: ['target', 'actions'],
          default: [
            'target',
            'accounts',
            'actions_display',
            'origin',
            'approved',
            'date_expired',
            'is_effective',
            'actions'
          ]
        },
        columnsMeta: {
          target: {
            label: this.$t('OpsWorkspace.Target'),
            minWidth: '200px',
            formatter: (row) => <span title={formatGrantTarget(row)}>{formatGrantTarget(row)}</span>
          },
          accounts: {
            minWidth: '140px',
            formatter: (row) => <span>{(row.accounts || []).join(', ') || '-'}</span>
          },
          actions_display: {
            label: this.$t('Action'),
            width: '160px',
            formatter: (row) => <span>{formatLabels(row.actions) || '-'}</span>
          },
          origin: {
            width: '140px',
            formatter: (row) => <span>{row.origin?.label || '-'}</span>
          },
          approved: {
            label: this.$t('OpsWorkspace.ApprovedBy'),
            width: '160px',
            formatter: (row) => {
              const by = row.approved_rule?.name || row.approved_by?.name || '-'
              return <span title={row.approve_type?.label}>{by}</span>
            }
          },
          date_expired: {
            width: '160px',
            formatter: (row) => (
              <span>{row.date_expired ? toSafeLocalDateStr(row.date_expired) : neverExpires}</span>
            )
          },
          is_effective: { width: '100px' },
          actions: {
            formatterArgs: {
              hasUpdate: false,
              hasClone: false,
              hasDelete: canRemove,
              canDelete: canRemove,
              afterDelete: () => vm.$emit('updated')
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
    onRequested(request) {
      // Requests matching an automatic approval rule join the pool right away.
      this.$refs.list?.reloadTable?.()
      this.$emit('requested', request)
    }
  }
}
</script>

<style lang="scss" scoped>
.ops-workspace-pool__intro {
  margin-bottom: 12px;
}
</style>
