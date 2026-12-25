import { computed, onActivated, onDeactivated, ref } from 'vue'

// TabPage captures the current route and mounts its tabs in the page heading.
// If the data arrives while KeepAlive has detached the page, defer the first
// render until it returns. Keep an already mounted tab bar in the cache.
export function useTabPageLoading() {
  const active = ref(true)
  const loading = ref(true)
  onActivated(() => {
    active.value = true
  })
  onDeactivated(() => {
    active.value = false
  })
  const tabsReady = computed((wasReady = false) => !loading.value && (wasReady || active.value))
  return { loading, tabsReady }
}
