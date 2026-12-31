<template>
  <footer class="action-bar">
    <div class="action-info" role="status"><slot /></div>
    <el-button
      :type="running ? 'danger' : 'primary'"
      size="default"
      :loading="running ? stopping : checking"
      :disabled="!running && disabled"
      :aria-label="actionLabel"
      @click="running ? $emit('stop') : $emit('run')"
    >
      <template #icon>
        <VideoPause v-if="running" />
        <Upload v-else-if="upload" />
        <VideoPlay v-else />
      </template>
      {{ running ? $t('Stop') : upload ? $t('Transfer') : $t('Execute') }}
    </el-button>
  </footer>
</template>

<script>
export default {
  name: 'QuickRunActions',
  props: {
    upload: Boolean,
    disabled: Boolean,
    running: Boolean,
    checking: Boolean,
    stopping: Boolean
  },
  emits: ['run', 'stop'],
  computed: {
    actionLabel() {
      if (this.upload) return this.running ? this.$t('Stop') : this.$t('Transfer')
      return this.running ? this.$t('StopJob') : this.$t('RunCommand')
    }
  }
}
</script>

<style scoped lang="scss">
.action-bar {
  display: flex;
  flex: none;
  align-items: center;
  gap: 16px;
  margin-top: 12px;
}
.action-info {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  overflow-wrap: anywhere;
}
.el-button {
  flex: none;
  min-width: 104px;
}
</style>
