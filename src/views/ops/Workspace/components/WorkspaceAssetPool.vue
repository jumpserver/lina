<template>
  <div>
    <el-alert type="info" :closable="false" class="ops-workspace-pool__intro">
      {{ $t('OpsWorkspace.AssetPoolHelp') }}
    </el-alert>
    <GenericListTable ref="list" :header-actions="headerActions" :table-config="tableConfig" />
    <WorkspaceAssetGrantDialog
      v-if="showGrantDialog"
      v-model:visible="showGrantDialog"
      :workspace="workspace"
      @added="onAdded"
    />
  </div>
</template>

<script lang="jsx">
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import GenericListTable from '@/layout/components/GenericListTable'
import { formatGrantTarget, formatLabels } from './assetPool'
import WorkspaceAssetGrantDialog from './WorkspaceAssetGrantDialog.vue'

/**
 * Assets granted to a team workspace. Members view it; owners may remove grants.
 */
export default {
  name: 'WorkspaceAssetPool',
  components: { GenericListTable, WorkspaceAssetGrantDialog },
  props: {
    workspace: { type: Object, required: true },
    canManage: { type: Boolean, default: false },
    canAdd: { type: Boolean, default: false }
  },
  emits: ['updated'],
  data() {
    const vm = this
    const neverExpires = this.$t('OpsWorkspace.NeverExpires')
    const canRemove = this.canManage || this.$hasPerm('workspaces.delete_workspaceassetgrant')
    // Grants carry the workspace organization: pick assets inside one organization.
    const canAdd = this.canAdd && !this.$store.getters.currentOrgIsRoot
    return {
      showGrantDialog: false,
      tableConfig: {
        url: `/api/v1/workspaces/asset-grants/?workspace=${this.workspace.id}`,
        permissions: { app: 'workspaces', resource: 'workspaceassetgrant' },
        columns: [
          'target',
          'accounts',
          'actions_display',
          'origin',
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
        hasCreate: canAdd,
        canCreate: canAdd,
        createTitle: this.$t('OpsWorkspace.AddAssets'),
        onCreate: () => {
          vm.showGrantDialog = true
        },
        hasBulkDelete: false,
        hasMoreActions: false,
        hasImport: false,
        hasExport: false
      }
    }
  },
  methods: {
    onAdded() {
      this.$refs.list?.reloadTable?.()
      this.$emit('updated')
    }
  }
}
</script>

<style lang="scss" scoped>
.ops-workspace-pool__intro {
  margin-bottom: 12px;
}
</style>
