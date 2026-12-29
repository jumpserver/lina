<template>
  <span class="session-duration">{{ duration }}</span>
</template>

<script>
import { computed, onActivated, onDeactivated, ref, watch } from 'vue'
import { safeDate } from '@/utils/common/time'
import { formatDuration } from '@/utils/common/duration'
import BaseFormatter from './base.vue'

// All visible live sessions share a clock. Historical rows never subscribe.
const now = ref(Date.now())
let readers = 0
let timer
function tick() {
  now.value = Date.now()
}

function useClock(enabled) {
  watch(
    enabled,
    (live, _, onCleanup) => {
      if (!live) return
      if (++readers === 1) {
        tick()
        timer = setInterval(tick, 1000)
      }
      onCleanup(() => {
        if (--readers === 0) clearInterval(timer)
      })
    },
    { immediate: true }
  )
}

export default {
  name: 'SessionDurationFormatter',
  extends: BaseFormatter,
  setup(props) {
    const active = ref(true)
    onActivated(() => {
      active.value = true
    })
    onDeactivated(() => {
      active.value = false
    })
    const device = computed(() => props.col.formatterArgs?.onlineDevice)
    const start = computed(() => {
      const value = device.value ? props.row.date_created : props.row.date_start
      return value ? safeDate(value).getTime() : NaN
    })
    const live = computed(
      () =>
        active.value &&
        Number.isFinite(start.value) &&
        (device.value || (!props.row.date_end && props.row.is_finished === false))
    )
    useClock(live)
    const duration = computed(() => {
      const end = live.value
        ? now.value
        : props.row.date_end && safeDate(props.row.date_end).getTime()
      if (end == null) return '-'
      return formatDuration(Math.floor((end - start.value) / 1000)) || '-'
    })
    return { duration }
  }
}
</script>

<style scoped>
.session-duration {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
</style>
