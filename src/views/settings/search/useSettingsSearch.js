import { computed, onBeforeUnmount, reactive, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useStore } from 'vuex'
import { message } from '@/utils/vue/message'
import { prefixedMode } from '@/layout/components/NavHeader/searchGroups'
import { resourceSelection } from '@/layout/components/NavHeader/resourceSearch'
import { matchSettings } from './match'
import { cancelSettingsNavigation, navigateToSetting } from './navigate'

export function useSettingsSearch(props, history) {
  const { t, locale } = useI18n()
  const store = useStore()
  const router = useRouter()
  const userId = computed(() => store.getters.currentUser?.id)
  const isOpen = ref(false)
  const search = ref('')
  const scope = ref('all')
  const canSearchAll = computed(() => props.resourceTypes.length > 0)
  const resourceInput = computed(() => resourceSelection(search.value, props.resourceTypes))
  const resourceType = computed(() => resourceInput.value?.type)
  // Keep the user's input intact so removing the symbol restores the original scope.
  const searchMode = computed(() => {
    const text = search.value.trim()
    if (text === '?' || text === '？') return 'help'
    // Explicit scopes never fall back to other sources when permission is missing.
    return prefixedMode(text)
  })
  const keyword = computed(() => {
    if (resourceInput.value) return resourceInput.value.expression.trim()
    const text = search.value.trim()
    return searchMode.value ? text.slice(1).trimStart() : text
  })
  const searchSettings = computed(
    () => props.canSearchSettings && (!searchMode.value || searchMode.value === 'settings')
  )
  // A settings workspace changes ranking and history. Only "@" limits the search.
  const settingsScope = computed(() => searchMode.value === 'settings')
  const preferSettings = computed(
    () => searchSettings.value && (settingsScope.value || scope.value === 'settings')
  )
  const loading = ref(false)
  const failed = ref(false)
  const pagesOnly = ref(false)
  const entries = shallowRef(null)
  const restoreId = ref()
  const matches = computed(() =>
    searchSettings.value ? matchSettings(entries.value || [], keyword.value) : []
  )
  let request = 0
  let pending
  let resume

  // Load the index for settings history or when a query needs it.
  const needed = computed(
    () => isOpen.value && searchSettings.value && (preferSettings.value || !!keyword.value)
  )

  function reset() {
    request++
    entries.value = null
    loading.value = failed.value = pagesOnly.value = false
  }

  async function load() {
    if (!needed.value) return
    const current = ++request
    loading.value = true
    failed.value = false
    try {
      const { loadSettingsIndex } = await import('./index')
      if (request !== current) return
      const index = await loadSettingsIndex()
      if (request !== current) return
      entries.value = index
      pagesOnly.value = false
    } catch (error) {
      if (request !== current) return
      // Older servers lack the index. A denial or network failure is not a missing endpoint.
      pagesOnly.value = error?.response?.status === 404
      if (pagesOnly.value) return
      if (error?.response?.status === 403 && settingsScope.value && searchSettings.value) {
        isOpen.value = false
        message.warning(t('SettingsSearch.Unavailable'))
      } else {
        failed.value = true
      }
    } finally {
      if (request === current) loading.value = false
    }
  }

  watch(needed, (enabled) => {
    if (enabled && !entries.value && !loading.value && !failed.value && !pagesOnly.value) {
      void load()
    }
  })
  watch(isOpen, (open) => {
    if (!open) {
      request++
      return
    }
    cancelSettingsNavigation()
    if (resume && preferSettings.value) {
      search.value = resume.query
      restoreId.value = resume.id
    }
    resume = null
  })
  watch(
    [
      locale,
      () => props.canSearchSettings,
      () => store.getters.viewRoutes,
      () => store.getters.currentOrgPerms,
      () => store.getters.currentOrg?.id,
      () => store.getters.hasValidLicense,
      () => store.getters.publicSettings
    ],
    () => {
      reset()
      if (needed.value) void load()
    }
  )
  watch(userId, () => {
    cancelSettingsNavigation()
    reset()
    pending = resume = null
    search.value = ''
    isOpen.value = false
  })
  onBeforeUnmount(reset)

  function choose(entry, keyboard) {
    if (!isOpen.value || !props.canSearchSettings) return
    pending = {
      entry,
      keyboard,
      query: search.value,
      onReady: history.onArrival('setting:' + entry.id)
    }
    isOpen.value = false
  }

  // Release the dialog focus trap before navigating, including across view shells.
  async function afterClose() {
    const selection = pending
    pending = null
    restoreId.value = undefined
    reset()
    if (!selection || !props.canSearchSettings) return
    if (store.getters.isMobile) store.dispatch('app/closeSideBar', { withoutAnimation: false })
    const current = request
    const previous = { id: selection.entry.id, query: selection.query }
    try {
      const result = await navigateToSetting(
        router,
        selection.entry,
        selection.keyboard,
        selection.onReady
      )
      if (current === request && result === 'blocked') resume = previous
    } catch {
      if (current !== request) return
      scope.value = 'settings'
      resume = previous
      failed.value = true
      isOpen.value = true
    }
  }

  const settings = reactive({
    entries,
    matches,
    loading,
    failed,
    pagesOnly,
    restoreId,
    load,
    choose,
    afterClose
  })
  return {
    isOpen,
    search,
    searchMode,
    keyword,
    scope,
    canSearchAll,
    resourceType,
    resourceInput,
    settingsScope,
    preferSettings,
    searchSettings,
    settings
  }
}
