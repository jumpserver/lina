<template>
  <el-tooltip
    :content="$t('ComponentLogs.LiveHelp')"
    :disabled="!canHover"
    :show-after="400"
    placement="top"
  >
    <el-button class="component-logs__live" type="primary" @click="openLive">
      <template #icon><Icon icon="terminal" aria-hidden="true" /></template>
      {{ $t('ComponentLogs.Live') }}
    </el-button>
  </el-tooltip>
</template>

<script>
import Icon from '@/components/Widgets/Icon/index.vue'
import { openWindow } from '@/utils/common/index'

export default {
  name: 'LiveLogButton',
  components: { Icon },
  props: {
    filters: { type: Object, required: true }
  },
  data() {
    return { canHover: window.matchMedia('(hover: hover)').matches }
  },
  methods: {
    openLive() {
      const { href } = this.$router.resolve({ name: 'ComponentLogTail', query: this.filters })
      openWindow(href)
    }
  }
}
</script>

<style scoped>
.component-logs__live.el-button {
  border-radius: var(--list-corner-radius, 4px);
}

.component-logs__live :deep(.el-icon) {
  font-size: 14px;
}
</style>
