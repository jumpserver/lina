<template>
  <TwoCol>
    <AutoDetailCard :key="detailKey" :fields="detailFields" :object="workspace" :url="url" />
    <template #right>
      <QuickActions :actions="quickActions" :title="$t('QuickUpdate')" />
    </template>
  </TwoCol>
</template>

<script>
import { QuickActions } from '@/components'
import AutoDetailCard from '@/components/Cards/DetailCard/auto'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'
import { opsSettings, opsSettingsPatch } from '@/utils/jms/opsWorkspace'
import { ADMIN_REQUEST, formatApprovers, formatOwners, workspaceUrl } from '../utils'

export default {
  name: 'WorkspaceAdminInfo',
  components: { AutoDetailCard, QuickActions, TwoCol },
  props: {
    workspace: { type: Object, required: true },
    canManage: { type: Boolean, default: false }
  },
  emits: ['updated'],
  computed: {
    url() {
      return workspaceUrl(this.workspace.id)
    },
    detailKey() {
      return `${this.workspace.id}:${this.workspace.date_updated}`
    },
    detailFields() {
      return [
        'name',
        { key: this.$t('OpsWorkspace.Slug'), value: this.workspace.slug },
        // The serializer label of org_name is not translated.
        { key: this.$t('Organization'), value: this.workspace.org_name || '-' },
        { key: this.$t('OpsWorkspace.Owners'), value: formatOwners(this.workspace) },
        'members_amount',
        {
          key: this.$t('OpsWorkspace.AssetApprovers'),
          value: formatApprovers(this, this.workspace)
        },
        'is_active',
        'comment',
        'created_by',
        'date_created',
        'date_updated'
      ]
    },
    quickActions() {
      const vm = this
      return [
        {
          title: this.$t('Active'),
          type: 'switch',
          attrs: {
            model: Boolean(this.workspace.is_active),
            disabled: !this.canManage,
            showTip: true,
            tip: this.$t('OpsWorkspace.InactiveHelp')
          },
          callbacks: {
            change: (value) => vm.update({ is_active: value })
          }
        },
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
              vm.update({ settings: opsSettingsPatch({ allow_operator_quick_run: value }) })
          }
        }
      ]
    }
  },
  methods: {
    async update(data) {
      try {
        await this.$axios.patch(this.url, data, ADMIN_REQUEST)
        this.$message.success(this.$t('UpdateSuccessMsg'))
      } finally {
        // Reload on failure too, so the switches show the saved values again.
        this.$emit('updated')
      }
    }
  }
}
</script>
