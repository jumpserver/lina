<template>
  <el-button
    v-button-tooltip="$t('ComponentLogs.LiveHelp')"
    class="component-logs__live"
    type="primary"
    @click="openLive"
  >
    <template #icon><Icon icon="terminal" aria-hidden="true" /></template>
    {{ $t('ComponentLogs.Live') }}
  </el-button>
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
