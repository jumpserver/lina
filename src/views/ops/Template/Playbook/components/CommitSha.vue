<template>
  <span v-if="sha" class="commit-sha">
    <el-tooltip :content="sha" placement="top">
      <code class="commit-sha__code">{{ short }}</code>
    </el-tooltip>
    <el-button
      :aria-label="$t('OpsGitProject.CopyCommit')"
      :title="$t('OpsGitProject.CopyCommit')"
      class="commit-sha__copy"
      link
      @click.stop="copy"
    >
      <el-icon><CopyDocument /></el-icon>
    </el-button>
  </span>
  <span v-else>-</span>
</template>

<script>
import { copyText } from '@/utils/common/index'
import { shortSha } from '@/utils/jms/gitProjects'

// A commit as its short SHA; the full SHA shows on hover and copies.
export default {
  name: 'CommitSha',
  props: {
    sha: { type: String, default: '' }
  },
  computed: {
    short() {
      return shortSha(this.sha)
    }
  },
  methods: {
    copy() {
      copyText(this.sha)
    }
  }
}
</script>

<style lang="scss" scoped>
.commit-sha {
  display: inline-flex;
  gap: 4px;
  align-items: center;
}

.commit-sha__code {
  padding: 0 4px;
  background: var(--el-fill-color-light);
  border-radius: var(--list-corner-radius, 4px);
  font-family: var(--el-font-family-monospace, monospace);
}

.commit-sha__copy {
  padding: 0;
}
</style>
