import { onActivated, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'
import { scopedLocalStorage } from '@/utils/storage'
import { treeSearchLimit } from './XTree/config'

const grantedList = /^\/api\/v1\/perms\/users\/(?:self|my|[0-9a-f-]{36})\/assets\/$/i
const labeledLists =
  /^\/api\/v1\/(assets\/(assets|hosts|devices|databases|clouds|webs|directories|customs|gpts)|accounts\/accounts|perms\/asset-permissions)\/$/
const accountLists = /^\/api\/v1\/accounts\/(accounts|account-risks|gathered-accounts)\/$/
const presentationKeys = new Set(['order', 'ordering', 'page', 'offset', 'limit', 'display'])

export function useTreeListSearch(scope, url = '') {
  const path = url.split('?')[0]
  // The workbench's asset pickers share its URL but use separate tree providers.
  const granted = scope !== 'asset-select' && grantedList.test(path)
  const supportsLabels = labeledLists.test(path)
  if (scope !== 'command-storage' && !supportsLabels && !accountLists.test(path) && !granted) {
    return null
  }
  const route = useRoute()
  const user = useStore().getters.currentUser?.id || 'anonymous'
  function preference(name, defaultEnabled = false) {
    const key = `jms.tree.${name}.${user}.${route.name || route.path}.${scope}`
    const read = () => {
      const value = scopedLocalStorage.getItem(key)
      return value == null ? defaultEnabled : value === '1'
    }
    const enabled = ref(read())
    watch(enabled, (value) => scopedLocalStorage.setItem(key, value ? '1' : '0'))
    onActivated(() => {
      enabled.value = read()
    })
    return enabled
  }
  const state = reactive({
    enabled: preference('follow-list'),
    riskOnly:
      path === '/api/v1/accounts/account-risks/' ? preference('risk-only', true) : undefined,
    showAllLabels: supportsLabels && preference('show-all-labels', true),
    url,
    query: null,
    // Keep the latest filters so enabling the link can apply them immediately.
    filters: null,
    metricsRevision: 0,
    supportsLabels
  })

  if (path) {
    // The list URL carries the current tree selection. Feeding that back
    // would hide sibling nodes on every tree click. Follow list filters only.
    // Defaults such as valid permissions are part of the initial, complete view.
    const nodePath = granted && path.replace(/assets\/$/, 'nodes/')
    // PAM dashboard links can supply filters on the first render. The normal
    // account metrics endpoints always count the unfiltered list.
    let baseline = accountLists.test(path) ? '[]' : undefined
    state.report = (listUrl, query) => {
      const target = listUrl.split('?')[0]
      if (target !== path && !(nodePath && target.startsWith(nodePath))) return
      const filters = Object.entries(query).filter(([key]) => !presentationKeys.has(key))
      const signature = JSON.stringify(filters.sort(([a], [b]) => a.localeCompare(b)))
      // A search opened from the header is already a user filter on the first request.
      baseline ??= granted && query.global_search ? '[]' : signature
      state.filters = Object.fromEntries(filters)
      state.query = filters.length && signature !== baseline ? state.filters : null
    }
  }
  return state
}

// List pagination, sorting and column presentation do not affect membership.
// The server runs the list's normal filters and pages the matching tree separately.
export function listTreeParams(state, setting, assetScope) {
  const view = setting.listTreeView
  const filters = state?.enabled && state.query
  // Label visibility is independent of whether counts follow the list filters.
  if (view === 'labels' && state?.supportsLabels) {
    // Labels get counts inline. Include the list's defaults (e.g. valid rules)
    // even before the list reports its filters. An empty linked query clears them.
    const labelFilters = state.enabled ? state.filters : null
    return {
      ...(labelFilters ?? setting.initialAmountFilters),
      ...(filters && { tree_filtered: 1 }),
      ...(state.showAllLabels && { tree_show_all_labels: 1 }),
      tree_view: view,
      limit: 1
    }
  }
  // Even with list linking off, risk-only trees need the branches of the full risk list.
  if (!view || (!filters && !state?.riskOnly)) return null
  const params = { ...filters, tree_view: view, limit: 1 }
  if (setting.amountColumns) params.tree_counts = false
  if (view === 'assets' || view === 'nodes' || view === 'users') {
    params.tree_scope = setting.listTreeScope || (assetScope === '1' ? 'direct' : 'all')
    if (setting.listTreeDisplay) params.tree_display = setting.listTreeDisplay
    if (setting.listTreeOrder) params.tree_order = setting.listTreeOrder
  }
  return params
}

export function listTreeLoader(vm, params) {
  return async ({ parent, next, keyword, limit, target, signal }) => {
    const query = { ...params }
    // The auto-expanded root can bring its first page and cursor with it.
    // Older servers return roots only and XTree loads their children lazily.
    if (
      !parent &&
      !keyword &&
      !vm.setting.amountColumns &&
      ['nodes', 'assets'].includes(params.tree_view) &&
      params.tree_display !== 'assets'
    ) {
      query.tree_initial_page = 1
    }
    if (parent) {
      const data = parent.meta?.data
      query.tree_parent = data?.resource_id ?? data?.id ?? parent.id
      query.tree_parent_type = parent.meta.type
      const focus = vm.setting.initialLabel
      if (focus?.key) {
        // Keep the ordering identical on subsequent pages of the same parent.
        if (parent.meta.type === 'label_root') {
          query.tree_focus = focus.key
        } else if (data?.key === focus.key && focus.value !== undefined) {
          query.tree_focus = focus.value
        }
      }
      if (next) query.tree_offset = next
    }
    if (keyword) {
      query.tree_search = keyword
      query.tree_limit = treeSearchLimit(limit)
      if (target) query.tree_target = target
      if (
        params.tree_view === 'labels' &&
        vm.$t('Untagged').toLocaleLowerCase().includes(keyword.toLocaleLowerCase())
      ) {
        query.tree_include_untagged = 1
      }
    }
    const inlineCounts = Boolean(
      parent && vm.inlineTreeAmounts && vm.countsVisible && vm.treeSetting.amountsEnabled
    )
    const load = async () => {
      // Preserve repeated lookup keys just like the table request. Bracketed
      // array names aren't understood by the list filter backend.
      const response = await vm.$axios.get(vm.treeListSearch.url, {
        params: query,
        paramsSerializer: { indexes: null },
        disableFlashErrorMsg: inlineCounts,
        signal
      })
      // An older server may ignore tree_view and return ordinary list rows.
      if (response?.tree_view !== params.tree_view || !Array.isArray(response.results)) {
        throw new Error('Unexpected list tree response')
      }
      const normalize = vm.setting.normalizeListTree
      return normalize ? normalize(response) : response
    }
    if (inlineCounts) {
      return vm.trackCountRequest([`children:${parent.id}`], signal, load)
    }
    try {
      return await load()
    } catch (error) {
      if (signal?.aborted || error?.code === 'ERR_CANCELED') throw error
      vm.$message.error(vm.$t('TreeFollowListSearchError'))
      if (parent || keyword) throw error
      return []
    }
  }
}
