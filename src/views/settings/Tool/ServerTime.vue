<template>
  <span v-if="currentTime" class="server-time" :title="$t('ServerTime')">
    <el-icon aria-hidden="true"><Clock /></el-icon>
    <span class="server-time__label">{{ $t('ServerTime') }}</span>
    <time>{{ currentTime }}</time>
  </span>
</template>

<script>
export default {
  name: 'ServerTime',
  data() {
    return { currentTime: '', timer: null, disposed: false }
  },
  async mounted() {
    const info = await this.$axios
      .get('/api/v1/settings/server-info/', {
        disableFlashErrorMsg: true
      })
      .catch(() => null)
    const timestamp = Date.parse(info?.CURRENT_TIME)
    if (!Number.isFinite(timestamp) || this.disposed) return
    const offset = timestamp - Date.now()
    const tick = () => {
      this.currentTime = this.$moment(Date.now() + offset).format('YYYY-MM-DD HH:mm:ss')
    }
    tick()
    this.timer = setInterval(tick, 1000)
  },
  beforeUnmount() {
    this.disposed = true
    clearInterval(this.timer)
  }
}
</script>

<style scoped>
.server-time {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.4;
  font-variant-numeric: tabular-nums;
}
@container settings-card (max-width: 410px) {
  .server-time__label {
    display: none;
  }
}
</style>
