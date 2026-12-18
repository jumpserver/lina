import { ref, watch } from 'vue'
import { scopedLocalStorage } from '@/utils/storage'

export function getTreeCountPreferenceKey(vm, scope) {
  const user = vm.$store?.getters?.currentUser?.id || 'anonymous'
  const page = vm.$route?.name || vm.$route?.path || ''
  return `jms.tree.counts.${user}.${page}.${scope}`
}

export function useTreeCountVisibility({ countPreferenceKey, showCountToggle = true }) {
  // A tree with fixed counts must ignore a previously saved "off" preference.
  const key = showCountToggle && countPreferenceKey
  const countsVisible = ref(!key || scopedLocalStorage.getItem(key) !== '0')
  if (key) {
    watch(countsVisible, (visible) => scopedLocalStorage.setItem(key, visible ? '1' : '0'))
  }
  return { countsVisible, showCountToggle }
}
