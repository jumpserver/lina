<template>
  <el-tag
    class="ticket-connection"
    :type="indicator.type"
    size="large"
    round
    role="status"
    :aria-label="t('TicketConnection.Section')"
  >
    <component :is="indicator.icon" class="status-icon" aria-hidden="true" />
    {{ indicator.label }}
  </el-tag>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  CircleCheckFilled,
  CircleCloseFilled,
  Refresh,
  RemoveFilled,
  WarningFilled
} from '@element-plus/icons-vue'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  getStatus: { type: Function, required: true },
  refresh: { type: Function, required: true }
})
const { t } = useI18n()
const status = ref('')
const indicator = computed(() => {
  const states = {
    disabled: { label: t('Disabled'), type: 'info', icon: RemoveFilled },
    unconfigured: { label: t('TicketConnection.Incomplete'), type: 'warning', icon: WarningFilled },
    connecting: { label: t('TicketConnection.Connecting'), type: 'warning', icon: Refresh },
    connected: { label: t('TicketConnection.Connected'), type: 'primary', icon: CircleCheckFilled },
    reconnecting: { label: t('TicketConnection.Reconnecting'), type: 'warning', icon: Refresh },
    auth_error: { label: t('TicketConnection.AuthError'), type: 'danger', icon: CircleCloseFilled }
  }
  return states[status.value] ?? { label: t('Offline'), type: 'danger', icon: CircleCloseFilled }
})

let timer
let revision = 0
function stop() {
  revision++
  clearTimeout(timer)
}
watch(
  () => props.getStatus(),
  (saved) => {
    stop()
    const current = revision
    status.value = saved
    const poll = async () => {
      try {
        const value = await props.refresh()
        if (current === revision) status.value = value
      } catch {
        if (current === revision) status.value = 'offline'
      }
      if (current === revision) timer = setTimeout(poll, 5000)
    }
    if (saved && saved !== 'disabled') timer = setTimeout(poll, 3000)
  },
  { immediate: true }
)
onBeforeUnmount(stop)
</script>

<style scoped>
.ticket-connection {
  font-size: 14px;
  font-weight: 600;
  color: color-mix(in srgb, var(--el-tag-text-color) 45%, var(--el-text-color-primary));
}
.status-icon {
  width: 17px;
  height: 17px;
  margin-right: 5px;
  vertical-align: -3px;
  fill: var(--el-tag-text-color);
}
</style>
