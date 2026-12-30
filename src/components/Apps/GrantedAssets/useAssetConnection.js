import { watch } from 'vue'
import { useStore } from 'vuex'
import { getPreference } from '@/api/settings'
import { addBasePath, openNewWindow } from '@/utils/common/index'

// Resolve the preference before the click. Opening a window after awaiting
// an API request loses the user gesture on browsers such as iPad Safari.
export function useAssetConnection(enabled = () => true) {
  const store = useStore()
  let newWindow = false
  watch(
    () => enabled() && store.getters.currentUser?.id,
    (userId, _, onCleanup) => {
      newWindow = false
      if (!userId) return
      let active = true
      onCleanup(() => {
        active = false
      })
      getPreference()
        .then((preferences) => {
          if (active) newWindow = preferences?.basic?.connect_default_open_method === 'new'
        })
        .catch(() => {
          // The default tab remains available if preferences could not be loaded.
        })
    },
    { immediate: true }
  )

  return function connectAsset(id, orgId = store.getters.currentOrg?.id) {
    const query = orgId ? '?org=' + encodeURIComponent(orgId) : ''
    const url = addBasePath('/luna/session/' + encodeURIComponent(id) + query)
    if (newWindow) openNewWindow(url)
    else window.open(url, '_blank')
  }
}
