import { shallowReactive } from 'vue'
import { loadPlatformIcon } from '@/utils/jms/index'
import request from '@/utils/request'
import { isProtocolFilter } from '../columnFilters.js'

// Keep suggestions local to the current list. Do not turn a text filter into
// a fixed choice or fetch a catalogue for every keystroke.
function catalogue(fetchOptions, namesOnly = false) {
  const source = shallowReactive({
    namesOnly,
    items: null,
    pending: null,
    failed: false,
    load() {
      if ((!source.items || source.failed) && !source.pending) {
        source.failed = false
        source.pending = fetchOptions()
          .then((items) => {
            source.items = items
          })
          .catch(() => {
            // An unavailable catalogue must still allow free text.
            source.failed = true
            source.items = []
          })
          .finally(() => {
            source.pending = null
          })
      }
      return source.pending
    }
  })
  return source
}

async function getList(url, params) {
  const data = await request.get(url, { params, disableFlashErrorMsg: true })
  return data.results || data
}

// Keep the current node, category and grant scope. Bound the response from
// older servers which would ignore name_options and return assets instead.
async function listOptions(url, key) {
  const items = await getList(url, { name_options: key, limit: 1, fields: 'id' })
  return items.filter((item) => item.value != null)
}

async function platformOptions(url, store) {
  if (url.includes('/perms/users/')) return listOptions(url, 'platform')
  const platforms = await store.dispatch('assets/getPlatforms', { silent: true })
  return platforms.map(({ name, type, icon_url }) => ({
    label: name,
    value: name,
    platformLogo: loadPlatformIcon(name, type?.value || type, icon_url)
  }))
}

async function roleOptions(scope) {
  const roles = await getList(`/api/v1/rbac/${scope}-roles/`, { fields_size: 'mini' })
  return roles.map(({ name, display_name }) => ({ label: display_name || name, value: name }))
}

async function assetOptions(store, key, url) {
  const { assetCategories } = await store.dispatch('assets/getAssetCategories')
  if (key === 'category') return assetCategories
  const category = new URLSearchParams(url.split('?')[1]).get('category')
  return assetCategories
    .filter((item) => !category || item.value === category)
    .flatMap((item) => item.types)
}

export function protocolOptions(url) {
  return catalogue(() => listOptions(url, 'protocols'))
}

export function withNameOptions(fields, url, store, getProtocolOptions) {
  const platforms = catalogue(() => platformOptions(url, store), true)
  return fields.map((field) => {
    if (field.type !== 'string' || field.children) return field
    switch (field.value) {
      case 'platform':
        return field.displayOptions?.some((option) => option.name === 'name')
          ? { ...field, catalogue: platforms }
          : field
      case 'exclude_platform':
      case 'platform__name':
        return { ...field, catalogue: platforms }
      case 'methods':
        return {
          ...field,
          catalogue: catalogue(() =>
            getList('/api/v1/terminal/components/connect-methods/', { flat: 1, os: 'all' })
          )
        }
      case 'protocol':
      case 'protocols':
        if (isProtocolFilter(field.value, field)) {
          return {
            ...field,
            protocolPairs: true,
            catalogue: getProtocolOptions?.() || protocolOptions(url)
          }
        }
        return { ...field, catalogue: catalogue(() => getList('/api/v1/assets/protocols/')) }
      case 'category':
      case 'type':
        if (!field.listUrl?.endsWith('/assets/platforms/')) return field
        return { ...field, catalogue: catalogue(() => assetOptions(store, field.value, url)) }
      case 'org_roles':
      case 'system_roles':
        if (!field.displayOptions?.some((option) => option.name === 'name')) return field
        return { ...field, catalogue: catalogue(() => roleOptions(field.value.split('_')[0])) }
      default:
        return field
    }
  })
}
