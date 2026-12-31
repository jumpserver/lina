import { computed, onActivated, onDeactivated, ref } from 'vue'

// TabPage publishes tabs to the sidebar for the current route.
// If the data arrives while KeepAlive has detached the page, defer the first
// render until it returns. Keep an already mounted page in the cache.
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
