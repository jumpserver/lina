import { computed, onDeactivated, onScopeDispose, ref, shallowRef } from 'vue'
import { debounce } from 'lodash-es'
import moment from 'moment'
import { getLokiLog } from '@/api/component'
import { getRecentDateRange } from '@/utils/common/time'

function formatLogs(streams) {
  const entries = []
  for (const { stream, values } of streams) {
    const component = stream.component.replace(/^jms_/, '')
    const source = [stream.component, stream.instance].filter(Boolean).join(' · ')
    for (const [ns, message] of values) {
      // Keep nanoseconds as strings for sorting. Number loses precision at this scale.
      const timestamp = moment(Number(ns.slice(0, -6)))
      entries.push({
        id: entries.length,
        ns,
        iso: timestamp.toISOString(),
        time: timestamp.format('YYYY-MM-DD HH:mm:ss.SSS'),
        component,
        source,
        message
      })
    }
  }
  return entries.sort((a, b) => b.ns.length - a.ns.length || b.ns.localeCompare(a.ns))
}

// The overview and an open dialog each own their filters and in-flight request.
export function useLogQuery({
  componentType,
  initialSearch = '',
  initialRange = getRecentDateRange(7)
} = {}) {
  const range = ref(initialRange)
  const search = ref(initialSearch)
  const appliedSearch = ref('')
  const entries = shallowRef([])
  const loading = ref(false)
  const failed = ref(false)
  const filters = computed(() => {
    const params = {}
    if (componentType) {
      // File logs use the service name, container logs use the jms_ prefix.
      params.components = componentType + '|jms_' + componentType
    }
    if (search.value.trim()) params.search = search.value.trim()
    return params
  })

  let request
  const delayedRefresh = debounce(refresh, 350)
  function cancel() {
    delayedRefresh.cancel()
    request?.abort()
    loading.value = false
  }
  onScopeDispose(cancel)
  onDeactivated(cancel)

  function searchLogs(value) {
    search.value = value
    cancel()
    delayedRefresh()
  }

  function selectDates([dateStart, dateEnd]) {
    range.value = { dateStart, dateEnd }
    refresh()
  }

  async function refresh() {
    cancel()
    request = new AbortController()
    const { signal } = request
    const { dateStart, dateEnd } = range.value
    const params = {
      ...filters.value,
      start: Math.floor(new Date(dateStart).getTime() / 1000),
      end: Math.floor(new Date(dateEnd).getTime() / 1000)
    }
    loading.value = true
    failed.value = false
    try {
      const streams = await getLokiLog(params, signal)
      if (signal.aborted) return
      entries.value = formatLogs(streams)
      appliedSearch.value = params.search || ''
    } catch {
      if (signal.aborted) return
      entries.value = []
      failed.value = true
    } finally {
      if (!signal.aborted) loading.value = false
    }
  }

  return {
    entries,
    loading,
    failed,
    range,
    search,
    appliedSearch,
    filters,
    searchLogs,
    selectDates,
    refresh
  }
}
