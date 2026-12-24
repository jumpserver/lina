<template>
  <TabPage v-model:active-menu="activeMenu" :submenu="submenu">
    <template #badge="{ tab }">
      <el-badge
        v-if="tab === 'pending' && approvalCount > 0"
        :value="approvalCount"
        size="small"
        type="primary"
      />
    </template>
    <AutoApprovalRuleList v-if="activeMenu === 'rules'" key="rules" />
    <template v-else>
      <el-alert
        v-if="activeMenu !== 'pending'"
        type="info"
        :closable="false"
        class="ops-approvals__help"
      >
        {{ $t('OpsWorkspace.ProcessedRequestsHelp') }}
      </el-alert>
      <WorkspaceAssetRequests
        v-if="activeMenu === 'pending'"
        key="pending"
        approvable
        :mine-only="false"
      />
      <WorkspaceAssetRequests v-else :key="activeMenu" :mine-only="false" :status="activeMenu" />
    </template>
  </TabPage>
</template>

<script>
import { defineAsyncComponent } from 'vue'
import { TabPage } from '@/layout/components'
import WorkspaceAssetRequests from '@/views/ops/Workspace/components/WorkspaceAssetRequests.vue'

/**
 * Asset requests to approve, in every team workspace of the organization where the
 * user approves requests, member or not, and the processed ones. Site messages to
 * approvers link here. Organization administrators also manage the automatic approval
 * rules here (`?tab=rules`), formerly in the console.
 */
export default {
  name: 'OpsAssetApprovals',
  components: {
    TabPage,
    WorkspaceAssetRequests,
    AutoApprovalRuleList: defineAsyncComponent(
      () => import('@/views/ops/WorkspaceAdmin/AutoApprovalRuleList.vue')
    )
  },
  data() {
    return {
      activeMenu: 'pending',
      submenu: [
        { title: this.$t('OpsWorkspace.PendingRequests'), name: 'pending' },
        { title: this.$t('OpsWorkspace.StatusApproved'), name: 'approved' },
        { title: this.$t('Rejected'), name: 'rejected' },
        {
          title: this.$t('OpsWorkspace.AutoApprovalRules'),
          name: 'rules',
          helpTip: this.$t('OpsWorkspace.AutoApprovalRulesHelp'),
          hidden: () => !this.$hasPerm('workspaces.view_workspaceassetautoapprovalrule')
        }
      ]
    }
  },
  computed: {
    approvalCount() {
      return this.$store.getters['opsWorkspace/approvalCount']
    }
  }
}
</script>

<style lang="scss" scoped>
.ops-approvals__help {
  margin-bottom: 12px;
}
</style>
