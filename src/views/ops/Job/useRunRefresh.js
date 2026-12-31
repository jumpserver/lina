import { onActivated, onBeforeUnmount, onDeactivated, onMounted } from 'vue'

// The next refresh is scheduled by the completed table load. Slow requests never pile up.
export function useRunRefresh() {
  let timer
  let refresh
  let pending = false
  let active = true
  function schedule(delay = 3000) {
    clearTimeout(timer)
    if (active && pending && !document.hidden && refresh) timer = setTimeout(refresh, delay)
  }
  function visibilityChanged() {
    schedule(0)
  }
  function stop() {
    active = false
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', visibilityChanged)
  }
  function start() {
    active = true
    document.addEventListener('visibilitychange', visibilityChanged)
    schedule()
  }
  onMounted(start)
  onActivated(start)
  onDeactivated(stop)
  onBeforeUnmount(stop)

  return {
    onRunsLoaded(event) {
      refresh = event.refresh
      pending = event.data.some(
        (row) =>
          row.is_finished === false ||
          [row.last_normal_status, row.last_check_status, row.last_status].some(
            (status) => status?.value === 'queued' || status?.value === 'running'
          )
      )
      schedule()
    },
    onRunSubmitted() {
      pending = true
      schedule(0)
    }
  }
}
