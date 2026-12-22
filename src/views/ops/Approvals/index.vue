<template>
  <TabPage v-model:active-menu="activeMenu" :submenu="submenu">
    <WorkspaceAssetRequests
      v-if="activeMenu === 'pending'"
      key="pending"
      approvable
      :mine-only="false"
    />
    <div v-else>
      <div class="ops-approvals__filter">
        <el-radio-group v-model="processedStatus" size="small">
          <el-radio-button value="approved">{{
            $t('OpsWorkspace.StatusApproved')
          }}</el-radio-button>
          <el-radio-button value="rejected">{{ $t('Rejected') }}</el-radio-button>
        </el-radio-group>
        <span class="ops-approvals__help">{{ $t('OpsWorkspace.ProcessedRequestsHelp') }}</span>
      </div>
      <WorkspaceAssetRequests :key="processedStatus" :mine-only="false" :status="processedStatus" />
    </div>
  </TabPage>
</template>

<script>
import { TabPage } from '@/layout/components'
import WorkspaceAssetRequests from '@/views/ops/Workspace/components/WorkspaceAssetRequests.vue'

/**
 * Asset requests to approve, in every team workspace of the organization where the
 * user approves requests, member or not. Site messages to approvers link here.
 */
export default {
  name: 'OpsAssetApprovals',
  components: { TabPage, WorkspaceAssetRequests },
  data() {
    return {
      activeMenu: 'pending',
      processedStatus: 'approved'
    }
  },
  computed: {
    submenu() {
      const count = this.$store.getters['opsWorkspace/approvalCount']
      const pending = this.$t('OpsWorkspace.PendingRequests')
      return [
        { title: count > 0 ? `${pending} (${count})` : pending, name: 'pending' },
        { title: this.$t('OpsWorkspace.Processed'), name: 'processed' }
      ]
    }
  },
  created() {
    this.$store.dispatch('opsWorkspace/loadApprovalCount', { force: true })
  }
}
</script>

<style lang="scss" scoped>
.ops-approvals__filter {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}

.ops-approvals__help {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
