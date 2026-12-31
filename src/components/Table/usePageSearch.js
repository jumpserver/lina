import { computed, inject } from 'vue'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'
import { hasTreeQuery } from '@/utils/vue/treeQuery'
import { searchScope } from './searchScope'
import { linkedGlobalSearch, workbenchAssets } from './globalSearch'
import { loadPinnedSearch } from './ListTable/TableAction/searchPresets'

export function usePageSearch(getUrl, tableName, treeFilters) {
  const route = useRoute()
  const tab = inject('getListPageTab', null)
  // Capture the owner while it is active. A kept-alive list observes the
  // router of the next page too, including its tab and organization.
  const activeTab = tab?.() || route.query.tab
  const linked = linkedGlobalSearch(route, activeTab)
  const page = [searchScope(route, useStore().getters), route.path, activeTab, tableName]
  const linkedTree = !!treeFilters && hasTreeQuery(route.query)
  const api = computed(() => {
    const path = (getUrl() || '').split(/[?#]/, 1)[0]
    // Favorites and ungrouped assets change endpoints within the same workbench
    // table. Keep the incoming search when the user switches tree branches.
    if (
      linked?.api === workbenchAssets.api &&
      /^\/api\/v1\/perms\/users\/self\/nodes\/[^/]+\/assets\/$/.test(path)
    ) {
      return linked.api
    }
    return path
  })
  return computed(() => {
    const key = JSON.stringify([...page, api.value])
    // Defer the very first row request, just like a pinned search. Do not
    // mount a pin behind the temporary conditions or let it track changes.
    const incoming = linked?.api === api.value ? linked : null
    const initial = incoming
      ? { globalSearch: incoming.search }
      : linkedTree
        ? null
        : loadPinnedSearch(key)
    return { key, linkedTree, incoming, initial }
  })
}
