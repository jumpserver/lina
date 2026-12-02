<template>
  <span class="settings-description">
    <template v-for="(segment, index) in segments" :key="index">
      <span v-if="segment.highlighted" class="settings-description__highlight">{{
        segment.text
      }}</span>
      <template v-else>{{ segment.text }}</template>
    </template>
  </span>
</template>

<script>
export default {
  name: 'SettingsDescription',
  props: {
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
</style>
