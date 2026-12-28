<template>
  <TwoCol>
    <AutoDetailCard :key="detailKey" :fields="detailFields" :object="workspace" :url="url" />
    <template #right>
      <QuickActions :actions="quickActions" :title="$t('OpsWorkspace.Settings')" />
    </template>
    <WorkspaceFormDialog
      v-if="showEditDialog"
      v-model:visible="showEditDialog"
      :workspace="workspace"
      @saved="$emit('updated')"
    />
  </TwoCol>
</template>

<script>
import { ElMessageBox } from 'element-plus'
import { QuickActions } from '@/components'
import AutoDetailCard from '@/components/Cards/DetailCard/auto'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'
import { MY_WORKSPACES_URL } from '@/store/modules/opsWorkspace'
import { opsSettings, opsSettingsPatch } from '@/utils/jms/opsWorkspace'
import WorkspaceFormDialog from './WorkspaceFormDialog.vue'

export default {
  name: 'WorkspaceInfo',
  components: { AutoDetailCard, QuickActions, TwoCol, WorkspaceFormDialog },
  props: {
    workspace: { type: Object, required: true },
    canManage: { type: Boolean, default: false }
  },
  emits: ['updated', 'deleted'],
  data() {
    return {
      showEditDialog: false
    }
  },
  computed: {
    url() {
      return `${MY_WORKSPACES_URL}${this.workspace.id}/`
    },
    detailKey() {
      return `${this.workspace.id}:${this.workspace.date_updated}`
    },
    detailFields() {
      const approvers = this.workspace.asset_approvers || []
      return [
        'name',
        { key: this.$t('OpsWorkspace.Slug'), value: this.workspace.slug },
        // The serializer label of org_name is not translated.
        { key: this.$t('Organization'), value: this.workspace.org_name || '-' },
        { key: this.$t('OpsWorkspace.MyRole'), value: this.workspace.my_role?.label || '-' },
        'members_amount',
        {
          key: this.$t('OpsWorkspace.AssetApprovers'),
          value: approvers.length
            ? approvers.map((user) => user.name || user.username).join(', ')
            : this.$t('OpsWorkspace.OrgAdminsApprove')
        },
        'comment',
        'created_by',
        'date_created'
      ]
    },
    quickActions() {
      const vm = this
      return [
        {
          title: this.$t('OpsWorkspace.AllowOperatorQuickRun'),
          type: 'switch',
          attrs: {
            model: Boolean(opsSettings(this.workspace).allow_operator_quick_run),
            disabled: !this.canManage,
            showTip: true,
            tip: this.$t('OpsWorkspace.AllowOperatorQuickRunHelp')
          },
          callbacks: {
            change: (value) =>
              vm.updateSettings(opsSettingsPatch({ allow_operator_quick_run: value }))
          }
        },
        {
          title: this.$t('OpsWorkspace.Edit'),
          has: this.canManage,
          attrs: { type: 'primary', label: this.$t('Update') },
          callbacks: {
            click: () => {
              vm.showEditDialog = true
            }
          }
        },
        {
          title: this.$t('OpsWorkspace.Delete'),
          has: this.canManage,
          attrs: { type: 'danger', label: this.$t('Delete') },
          callbacks: { click: () => vm.deleteWorkspace() }
        }
      ]
    }
  },
  methods: {
    async updateSettings(settings) {
      try {
        await this.$axios.patch(this.url, { settings })
        this.$message.success(this.$t('UpdateSuccessMsg'))
      } finally {
        this.$emit('updated')
      }
    },
    async deleteWorkspace() {
      try {
        await ElMessageBox.confirm(
          this.$t('OpsWorkspace.DeleteConfirm', { name: this.workspace.name }),
          this.$t('Warning'),
          {
            type: 'warning',
            confirmButtonText: this.$t('Delete'),
            cancelButtonText: this.$t('Cancel'),
            confirmButtonClass: 'el-button--danger'
          }
        )
      } catch {
        return
      }
      await this.$axios.delete(this.url)
      this.$message.success(this.$t('DeleteSuccessMsg'))
      this.$emit('deleted')
    }
  }
}
</script>
