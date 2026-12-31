<template>
  <div>
    <div class="approval-filters">
      <el-radio-group v-model="status" :aria-label="$t('Status')">
        <el-radio-button value="pending">{{ $t('OpsWorkspace.PendingRequests') }}</el-radio-button>
        <el-radio-button value="approved">{{ $t('OpsWorkspace.StatusApproved') }}</el-radio-button>
        <el-radio-button value="rejected">{{ $t('Rejected') }}</el-radio-button>
      </el-radio-group>
      <el-select v-if="workspace" v-model="scope" :aria-label="$t('OpsWorkspace.Workspace')">
        <el-option value="all" :label="$t('OpsWorkspace.AllTeamWorkspaces')" />
        <el-option value="current" :label="$t('OpsWorkspace.CurrentWorkspace')" />
      </el-select>
    </div>
    <el-alert v-if="status !== 'pending'" type="info" :closable="false" class="approval-help">
      {{ $t('OpsWorkspace.ProcessedRequestsHelp') }}
    </el-alert>
    <WorkspaceAssetRequests
      :key="`${scope}:${status}`"
      :workspace="scope === 'current' ? workspace : null"
      :approvable="scope === 'all' && status === 'pending'"
      :mine-only="false"
      :status="status"
    />
  </div>
</template>

<script>
import WorkspaceAssetRequests from '@/views/ops/Workspace/components/WorkspaceAssetRequests.vue'

export default {
  name: 'OpsAssetApprovals',
  components: { WorkspaceAssetRequests },
  props: {
    workspace: { type: Object, default: null }
  },
  computed: {
    status: {
      get() {
        const value = this.$route.query.approvalStatus
        return ['approved', 'rejected'].includes(value) ? value : 'pending'
      },
      set(value) {
        this.updateFilter('approvalStatus', value)
      }
    },
    scope: {
      get() {
        return this.workspace && this.$route.query.approvalScope === 'current' ? 'current' : 'all'
      },
      set(value) {
        this.updateFilter('approvalScope', value)
      }
    }
  },
  methods: {
    updateFilter(key, value) {
      const { path, query, hash } = this.$route
      this.$router.replace({ path, query: { ...query, [key]: value }, hash })
    }
  }
}
</script>

<style lang="scss" scoped>
.approval-filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;

  .el-select {
    width: 200px;
    max-width: 100%;
  }
}

.approval-filters,
.approval-help {
  margin-bottom: 12px;
}
</style>
