<template>
  <span
    class="settings-description"
    :class="{ 'settings-description--notice': notice }"
    :role="notice ? 'note' : undefined"
  >
    <el-icon v-if="notice" aria-hidden="true" class="settings-description__icon"
      ><InfoFilled
    /></el-icon>
    <span>
      <template v-for="(segment, index) in segments" :key="index">
        <span v-if="segment.highlighted" class="settings-description__highlight">{{
          segment.text
        }}</span>
        <template v-else>{{ segment.text }}</template>
      </template>
    </span>
  </span>
</template>

<script>
import { InfoFilled } from '@element-plus/icons-vue'

export default {
  name: 'SettingsDescription',
  components: { InfoFilled },
  props: {
    notice: Boolean,
    text: { type: String, default: '' },
    highlights: { type: Array, default: () => [] }
  },
  computed: {
    segments() {
      const tokens = [
        ...new Set(this.highlights.filter((item) => typeof item === 'string' && item))
      ].sort((left, right) => right.length - left.length)
      const segments = []
      let offset = 0
      while (offset < this.text.length) {
        let position = -1
        let matched = ''
        for (const token of tokens) {
          const index = this.text.indexOf(token, offset)
          // Longer literals win when several tokens start at the same place.
          if (index !== -1 && (position === -1 || index < position)) {
            position = index
            matched = token
          }
        }
        if (position === -1) {
          segments.push({ text: this.text.slice(offset), highlighted: false })
          break
        }
        if (position > offset) {
          segments.push({ text: this.text.slice(offset, position), highlighted: false })
        }
        segments.push({ text: matched, highlighted: true })
        offset = position + matched.length
      }
      return segments
    }
  }
}
</script>

<style scoped>
.settings-description {
  overflow-wrap: anywhere;
}

.settings-description--notice {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: start;
  gap: 8px;
  box-sizing: border-box;
  width: 100%;
  padding: 10px 14px;
  border: 1px solid var(--el-color-info-light-7);
  border-radius: 6px;
  background: var(--el-color-info-light-9);
  color: var(--el-text-color-regular);
  font-size: 13px;
  line-height: 1.7;
  white-space: normal;
  word-break: normal;
}

.settings-description__icon {
  margin-top: 3px;
  color: var(--color-info);
  font-size: 15px;
}

.settings-description__highlight {
  padding: 1px 4px;
  border-radius: 4px;
  background-color: var(--el-fill-color-light);
  color: inherit;
  font: inherit;
  overflow-wrap: anywhere;
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
}

.settings-description--notice .settings-description__highlight {
  background-color: var(--el-color-info-light-8);
  color: var(--el-text-color-primary);
  font-family: var(--el-font-family-monospace, ui-monospace, monospace);
}
</style>
