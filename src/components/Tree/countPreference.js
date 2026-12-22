import { ref, watch } from 'vue'
import { scopedLocalStorage } from '@/utils/storage'

export function getTreeCountPreferenceKey(vm, scope) {
  const user = vm.$store?.getters?.currentUser?.id || 'anonymous'
  const page = vm.$route?.name || vm.$route?.path || ''
  return `jms.tree.counts.${user}.${page}.${scope}`
}

export function useTreeVisibilityPreference(key) {
  const visible = ref(!key || scopedLocalStorage.getItem(key) !== '0')
  if (key) {
    watch(visible, (enabled) => scopedLocalStorage.setItem(key, enabled ? '1' : '0'))
  }
  return visible
}

export function useTreeCountVisibility({ countPreferenceKey, showCountToggle = true }) {
  // A tree with fixed counts must ignore a previously saved "off" preference.
  const countsVisible = useTreeVisibilityPreference(showCountToggle && countPreferenceKey)
  return { countsVisible, showCountToggle }
}
