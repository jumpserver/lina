<template>
  <div class="host-keys">
    <template v-if="lines.length">
      <code v-for="line in lines" :key="line" class="host-keys__line">{{ line }}</code>
    </template>
    <span v-else class="host-keys__empty">{{ $t('OpsGitProject.NoHostKey') }}</span>
    <el-button
      v-if="canReset && lines.length"
      :loading="resetting"
      class="host-keys__reset"
      link
      type="warning"
      @click="reset"
    >
      {{ $t('OpsGitProject.ResetHostKey') }}
    </el-button>
  </div>
</template>

<script>
import { fingerprintLines, resetHostKeyUrl } from '@/utils/jms/gitProjects'

// SSH host keys a Git project recorded on its first sync, and resetting them so the next
// sync records the server's current key.
export default {
  name: 'HostKeyFingerprints',
  props: {
    projectId: { type: String, required: true },
    fingerprints: { type: Array, default: () => [] },
    canReset: { type: Boolean, default: false },
    // Called with the project the reset returned.
    done: { type: Function, default: () => {} }
  },
  data() {
    return { resetting: false }
  },
  computed: {
    lines() {
      return fingerprintLines(this.fingerprints)
    }
  },
  methods: {
    async reset() {
      try {
        await this.$confirm(
          this.$t('OpsGitProject.ResetHostKeyConfirm'),
          this.$t('OpsGitProject.ResetHostKey'),
          { type: 'warning', confirmButtonClass: 'el-button--warning' }
        )
      } catch {
        return
      }
      this.resetting = true
      try {
        const data = await this.$axios.post(resetHostKeyUrl(this.projectId))
        this.$message.success(this.$t('OpsGitProject.ResetHostKeyDone'))
        this.done(data)
      } finally {
        this.resetting = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.host-keys {
  display: flex;
  flex-direction: column;
  gap: 4px;
  align-items: flex-start;
  min-width: 0;
}

.host-keys__line {
  font-family: var(--el-font-family-monospace, monospace);
  font-size: 12px;
  word-break: break-all;
}

.host-keys__empty {
  color: var(--el-text-color-secondary);
}

.host-keys__reset {
  padding: 0;
  height: auto;
}
</style>
