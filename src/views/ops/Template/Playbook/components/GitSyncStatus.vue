<template>
  <span class="git-sync-status">
    <el-tag :type="tagType" disable-transitions size="small">
      <span class="git-sync-status__tag">
        <el-icon v-if="running" class="is-loading"><Loading /></el-icon>
        <span>{{ label }}</span>
      </span>
    </el-tag>
    <span v-if="showTime && project.last_synced_at" class="git-sync-status__time">
      {{ project.last_synced_at }}
    </span>
  </span>
</template>

<script>
import { SYNC_STATUSES, syncStatus, syncStatusTagType } from '@/utils/jms/gitProjects'

// The sync status of a Git project as a tag, optionally with the time of the last sync.
export default {
  name: 'GitSyncStatus',
  props: {
    project: { type: Object, required: true },
    showTime: { type: Boolean, default: false }
  },
  computed: {
    status() {
      return syncStatus(this.project)
    },
    running() {
      return this.status === SYNC_STATUSES.running
    },
    tagType() {
      return syncStatusTagType(this.status)
    },
    label() {
      return this.project.sync_status?.label || this.$t(`OpsGitProject.SyncStatuses.${this.status}`)
    }
  }
}
</script>

<style lang="scss" scoped>
.git-sync-status {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px 8px;
  align-items: center;
}

.git-sync-status__tag {
  display: inline-flex;
  gap: 4px;
  align-items: center;
}

.git-sync-status__time {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
