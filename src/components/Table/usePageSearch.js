import { computed, inject } from 'vue'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'
import { hasTreeQuery } from '@/utils/vue/treeQuery'
import { searchScope } from './searchScope'
import { loadPinnedSearch } from './ListTable/TableAction/searchPresets'

export function usePageSearch(getUrl, tableName, treeFilters) {
  const route = useRoute()
  const tab = inject('getListPageTab', null)
  // Capture the owner while it is active. A kept-alive list observes the
  // router of the next page too, including its tab and organization.
  const activeTab = tab?.() || route.query.tab
  const page = [searchScope(route, useStore().getters), route.path, activeTab, tableName]
  const linkedTree = !!treeFilters && hasTreeQuery(route.query)
  const key = computed(() => JSON.stringify([...page, (getUrl() || '').split(/[?#]/, 1)[0]]))
  return computed(() => ({
    key: key.value,
    linkedTree,
    initial: linkedTree ? null : loadPinnedSearch(key.value)
  }))
}
