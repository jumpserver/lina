<template>
  <div>
    <div class="ops-approvals__filter">
      <el-radio-group v-model="status" size="small">
        <el-radio-button value="pending">{{ pendingTitle }}</el-radio-button>
        <el-radio-button value="approved">{{ $t('OpsWorkspace.StatusApproved') }}</el-radio-button>
        <el-radio-button value="rejected">{{ $t('Rejected') }}</el-radio-button>
      </el-radio-group>
      <span v-if="status !== 'pending'" class="ops-approvals__help">
        {{ $t('OpsWorkspace.ProcessedRequestsHelp') }}
      </span>
    </div>
    <WorkspaceAssetRequests
      v-if="status === 'pending'"
      key="pending"
      approvable
      :mine-only="false"
    />
    <WorkspaceAssetRequests v-else :key="status" :mine-only="false" :status="status" />
  </div>
</template>

<script>
import WorkspaceAssetRequests from '@/views/ops/Workspace/components/WorkspaceAssetRequests.vue'

/**
 * Asset requests to approve, in every team workspace of the organization where the
 * user approves requests, member or not, and the processed ones. A tab of the job
 * center home; site messages to approvers link here.
 */
export default {
  name: 'OpsAssetApprovals',
  components: { WorkspaceAssetRequests },
  data() {
    return {
      status: 'pending'
    }
  },
  computed: {
    pendingTitle() {
      const count = this.$store.getters['opsWorkspace/approvalCount']
      const pending = this.$t('OpsWorkspace.PendingRequests')
      return count > 0 ? `${pending} (${count})` : pending
    }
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
