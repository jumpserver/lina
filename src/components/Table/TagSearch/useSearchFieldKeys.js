import { computed, reactive } from 'vue'
import { useStore } from 'vuex'
import { scopedLocalStorage } from '@/utils/storage'

// Share the preference with mounted lists, including ones without column settings.
const preferences = reactive(new Map())

export function useSearchFieldKeys() {
  const store = useStore()
  const key = computed(() => 'showSearchFieldKeys:' + store.getters.currentUser?.id)
  const debugDev = computed(() => store.state.common.debugDev)
  const showSearchFieldKeys = computed({
    get: () =>
      debugDev.value &&
      (preferences.get(key.value) ?? scopedLocalStorage.getItem(key.value) === 'true'),
    set(value) {
      if (!debugDev.value) return
      preferences.set(key.value, value)
      scopedLocalStorage.setItem(key.value, String(value))
    }
  })
  return { debugDev, showSearchFieldKeys }
}
