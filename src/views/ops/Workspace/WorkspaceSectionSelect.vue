<template>
  <div ref="container" class="workspace-section-select">
    <div ref="segments" class="section-options" :class="{ 'is-hidden': compact }" :inert="compact">
      <SegmentedControl
        :aria-label="label"
        :model-value="active"
        :options="options"
        @change="select"
      >
        <template #default="{ item }">
          <span :class="{ 'section-start': item.divided }">{{ item.label }}</span>
        </template>
      </SegmentedControl>
    </div>
    <el-select v-if="compact" :aria-label="label" :model-value="active" @change="select">
      <el-option
        v-for="item in options"
        :key="item.value"
        :value="item.value"
        :label="item.label"
      />
    </el-select>
  </div>
</template>

<script>
import { ref } from 'vue'
import SegmentedControl from '@/components/Common/SegmentedControl'
import { useContainerWidth } from '@/composables/useContainerWidth'

export default {
  components: { SegmentedControl },
  props: {
    label: { type: String, required: true },
    active: { type: String, required: true },
    options: { type: Array, required: true },
    clearQueryKeys: { type: Array, default: () => [] }
  },
  setup() {
    const container = ref()
    const segments = ref()
    return {
      container,
      segments,
      available: useContainerWidth(container),
      requiredWidth: useContainerWidth(segments)
    }
  },
  computed: {
    compact() {
      return this.available > 0 && this.requiredWidth > this.available
    }
  },
  methods: {
    select(tab) {
      if (tab === this.active) return
      const to = this.options.find((item) => item.value === tab)?.to
      if (to) return to.path === this.$route.path ? this.$router.replace(to) : this.$router.push(to)
      const { path, query, hash } = this.$route
      const next = { ...query, tab }
      for (const key of this.clearQueryKeys) delete next[key]
      return this.$router.replace({ path, query: next, hash })
    }
  }
}
</script>

<style lang="scss" scoped>
.workspace-section-select {
  position: relative;
  overflow: clip;
  flex: none;
  min-width: 0;

  .section-options {
    width: max-content;
    white-space: nowrap;

    :deep(.el-segmented__item:has(.section-start)) {
      position: relative;
      margin-inline-start: 12px;
      &::before {
        content: '';
        position: absolute;
        inset-inline-start: -6px;
        top: 50%;
        transform: translateY(-50%);
        height: 14px;
        border-inline-start: 1px solid var(--el-border-color);
      }
    }

    // Keep measuring the translated labels when the compact selector is visible.
    &.is-hidden {
      position: absolute;
      visibility: hidden;
    }
  }

  .el-select {
    max-width: 240px;
  }
}
</style>
