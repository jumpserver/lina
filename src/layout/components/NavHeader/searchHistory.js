import { computed, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'
import { ObjectLocalStorage } from '@/utils/common/objectLocalStorage'

const limit = 10

function ids(values) {
  return Array.isArray(values) ? values.filter((id) => typeof id === 'string' && id) : []
}

function read(storage) {
  if (!storage) return []
  const visits = storage.get('visits')
  if (visits !== undefined) return ids(visits).slice(0, limit)

  // The two previous lists had no timestamps. Preserve their relative order once.
  const previous = [...ids(storage.get('chosen')), ...ids(storage.get('pages'))]
  const merged = [...new Set(previous)].slice(0, limit)
  if (merged.length && storage.set('visits', merged)) {
    storage.set('chosen', undefined)
    storage.set('pages', undefined)
  }
  return merged
}

export function useSearchHistory() {
  const store = useStore()
  const route = useRoute()
  const key = computed(() => {
    const { currentUser, currentOrg, preOrg } = store.getters
    const org = (currentOrg?.is_system && preOrg?.id) || route.query.oid || currentOrg?.id
    return currentUser?.id && org ? `searchDestinations:${currentUser.id}:${org}` : ''
  })
  const storage = computed(() => (key.value ? new ObjectLocalStorage(key.value) : null))
  const visits = ref([])

  function refresh() {
    visits.value = read(storage.value)
  }
  watch(key, refresh, { immediate: true })

  // Keep one most-recent-first list. Re-read before writing to include visits in other tabs.
  function visit(id, origin = storage.value) {
    if (!origin || !id) return
    const previous = read(origin)
    const next = [id, ...previous.filter((item) => item !== id)].slice(0, limit)
    if (previous[0] !== id) origin.set('visits', next)
    if (storage.value === origin) visits.value = next
  }

  // Capture the originating organization before a cross-view navigation.
  function onArrival(id) {
    const owner = store.getters.currentUser?.id
    const origin = storage.value
    return () => {
      if (owner === store.getters.currentUser?.id) visit(id, origin)
    }
  }

  function clear(scope, model) {
    visits.value = read(storage.value).filter((id) => {
      if (model) return !id.startsWith(model + ':')
      if (scope === 'settings') return !id.startsWith('setting:') && !id.startsWith('/settings')
      if (scope === 'resource') return id.startsWith('/') || id.startsWith('setting:')
      if (scope === 'all') return id.startsWith('setting:')
      return !id.startsWith('/')
    })
    storage.value?.set('visits', visits.value)
  }

  return reactive({ key, visits, visit, refresh, onArrival, clear })
}
