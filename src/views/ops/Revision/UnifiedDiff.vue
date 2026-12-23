<template>
  <pre class="unified-diff"><code
    v-for="(line, index) in lines"
    :key="index"
    :class="`unified-diff__line is-${line.kind}`"
  >{{ line.text || ' ' }}</code></pre>
</template>

<script>
import { splitUnifiedDiff } from '@/utils/jms/resourceRevisions'

// A unified diff with added and removed lines coloured.
export default {
  name: 'UnifiedDiff',
  props: {
    diff: { type: String, default: '' }
  },
  computed: {
    lines() {
      return splitUnifiedDiff(this.diff)
    }
  }
}
</script>

<style lang="scss" scoped>
.unified-diff {
  max-height: 420px;
  margin: 0;
  overflow: auto;
  padding: 8px 0;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  background: var(--el-fill-color-lighter);
  font-family: var(--el-font-family-mono, Menlo, Consolas, monospace);
  font-size: 12px;
  line-height: 1.6;
}

.unified-diff__line {
  display: block;
  min-width: max-content;
  padding: 0 12px;
  white-space: pre;

  &.is-add {
    background: var(--el-color-success-light-9);
    color: var(--el-color-success-dark-2);
  }

  &.is-del {
    background: var(--el-color-danger-light-9);
    color: var(--el-color-danger-dark-2);
  }

  &.is-hunk {
    color: var(--el-color-primary);
  }

  &.is-meta {
    color: var(--el-text-color-secondary);
  }
}
</style>
