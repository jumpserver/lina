import { onScopeDispose, ref, watch } from 'vue'
import { optionUrlMeta } from '@/api/common'

// Keep labels consistent in header menus, search suggestions and applied filters.
// Only relabel choices supplied by OPTIONS, preserving their keys and order.
function withChoiceLabels(data, columns) {
  let filters
  for (const [name, column] of Object.entries(columns || {})) {
    const labels = column?.formatterArgs?.choiceLabels
    const field = data?.filters?.[name]
    if (!labels || !field?.choices?.length) continue
    filters ??= { ...data.filters }
    filters[name] = {
      ...field,
      choices: field.choices.map((choice) => ({
        ...choice,
        label: labels[choice.value] ?? choice.label
      }))
    }
  }
  return filters ? { ...data, filters } : data
}

// Both the toolbar and the columns must use the same schema. A failed
// request is not an empty schema: applying defaults could discard a pin.
export function useTableMetadata(props) {
  const metadataFailed = ref(false)
  const hasLabelColumn = ref(false)
  // Tree selection and pagination change the row query, not the schema.
  const resource = () => props.tableConfig.url?.split(/[?#]/, 1)[0]
  let controller
  let request

  function reset() {
    controller?.abort()
    request = null
    metadataFailed.value = false
    hasLabelColumn.value = false
  }
  watch(resource, reset, { flush: 'sync' })
  onScopeDispose(reset)

  function getTableMetadata() {
    if (!resource()) return Promise.resolve({})
    if (request) return request

    const url = `${resource()}?display=1`
    controller = new AbortController()
    const { signal } = controller
    const load = () =>
      props.tableMetadataProvider
        ? props.tableMetadataProvider(url)
        : optionUrlMeta(url, {
            signal,
            disableFlashErrorMsg: true,
            'axios-retry': {
              retries: 1,
              retryDelay: () => 200,
              retryCondition: (error) =>
                !signal.aborted &&
                (error.code === 'ERR_NETWORK' || [502, 503, 504].includes(error.response?.status))
            }
          })
    request = Promise.resolve()
      .then(load)
      .then((data) => {
        // LabelFilterBackend handles labels separately from the filters map.
        const labels = data?.actions?.GET?.labels
        if (!signal.aborted) hasLabelColumn.value = !!labels && !labels.write_only
        return withChoiceLabels(data, props.tableConfig.columnsMeta)
      })
      .catch(() => {
        if (!signal.aborted) {
          request = null
          metadataFailed.value = true
        }
        return null
      })
    return request
  }
  return { getTableMetadata, metadataFailed, hasLabelColumn }
}
