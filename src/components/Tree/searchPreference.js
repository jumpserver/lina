import { ref } from 'vue'
import { scopedLocalStorage } from '@/utils/storage'

export function useTreeSearchVisibility({ searchPreferenceKey: key }) {
  const searchFocused = ref(false)
  const searchVisible = ref(!!key && scopedLocalStorage.getItem(key) === '1')

  function toggleSearchVisibility() {
    searchVisible.value = !searchVisible.value
    if (!searchVisible.value) searchFocused.value = false
    if (key) scopedLocalStorage.setItem(key, searchVisible.value ? '1' : '0')
  }

  return { searchVisible, searchFocused, toggleSearchVisibility }
}
