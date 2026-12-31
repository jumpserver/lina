import { ObjectLocalStorage } from '@/utils/common/objectLocalStorage'
import { newURL } from '@/utils/common/index'

export const DEFAULT_PAGE_SIZES = [15, 30, 50, 100]

// Only explicit user choices belong here. Content measurement, scrolling and
// selection must never turn into persistent table settings.
export class TablePreferences {
  constructor(key, config) {
    this.key = key
    this.storage = key ? new ObjectLocalStorage('tablePreferences', key) : null
    const saved = this.storage?.get() || {}
    const sizes = config.paginationSizes || DEFAULT_PAGE_SIZES
    this.defaultSize = config.paginationSize || sizes[0]
    this.saveSize = config.savePageSize !== false && config.hasPagination !== false
    // Old versions shared the page size by API path. Use it only until the
    // first local choice or reset, leaving other lists on that path intact.
    const legacySize =
      this.saveSize && key && config.url && !config.paginationSize && saved.pageSize === undefined
        ? new ObjectLocalStorage('tableSize').get(newURL(config.url).pathname)
        : null
    const size = Number(saved.pageSize ?? legacySize)
    this.pageSize = this.saveSize && sizes.includes(size) ? size : this.defaultSize
    this.widths =
      saved.widths && typeof saved.widths === 'object' && !Array.isArray(saved.widths)
        ? saved.widths
        : {}
    const { prop, order } = saved.sort || {}
    this.sort =
      typeof prop === 'string' && prop && ['ascending', 'descending'].includes(order)
        ? { prop, order }
        : null
  }

  get changed() {
    return !!this.sort || this.pageSize !== this.defaultSize || Object.keys(this.widths).length > 0
  }

  validateWidths(columns) {
    const widths = {}
    for (const { prop, type, resizable } of columns) {
      const width = this.widths[prop]
      if (
        prop &&
        prop !== 'actions' &&
        resizable !== false &&
        !['index', 'expand', 'selection'].includes(type) &&
        Number.isFinite(width) &&
        width > 0
      ) {
        widths[prop] = width
      }
    }
    this.widths = widths
  }

  save() {
    this.storage?.set({
      widths: this.widths,
      sort: this.sort,
      // A reset follows the list's default even if it changes in a later release.
      pageSize: this.pageSize !== this.defaultSize ? this.pageSize : null
    })
  }

  reset() {
    this.widths = {}
    this.sort = null
    this.pageSize = this.defaultSize
    this.save()
  }
}
