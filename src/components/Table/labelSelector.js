import { labelHex } from '../Widgets/ILabel/colorPresets.js'

export const LABEL_FOCUSABLE =
  '.label-filter__option:enabled, .label-filter__option input[type="checkbox"]:enabled, .label-filter__empty .label-filter__link'

export const LABEL_API = '/api/v1/labels/labels/'
const LABEL_LIMIT = 200
const pageParams = { limit: LABEL_LIMIT, order: 'name,value' }
const LABEL_CACHE_TTL = 5 * 60 * 1000
const defaultLabelCache = new Map()

// Concrete values carry their own color. Resolve a key's current palette at
// render time so a saved wildcard includes later additions too.
export function labelCondition(t, key, value, color) {
  const text = t('Label') + ': ' + (key || t('None'))
  if (value == null || value === '*') return { text }
  return { text: text + '/' + value, labelColor: color || 'var(--el-text-color-placeholder)' }
}

export function labelTitle(t, name, value) {
  const title = t('LabelName') + ' = ' + name
  return value == null || value === '*'
    ? title
    : title + ' / ' + t('LabelFilterValueLabel') + ' = ' + value
}

function normalizeLabelListResponse(data) {
  const results = Array.isArray(data) ? data : data?.results
  return Array.isArray(results) ? results : []
}

function labelPage(data, offset) {
  const labels = normalizeLabelListResponse(data)
  const end = offset + labels.length
  return { labels, next: labels.length && end < data?.count ? end : null }
}

function getDefaultLabelPage(axios, cacheKey) {
  const cached = defaultLabelCache.get(cacheKey)
  if (cached?.page && cached.expiresAt > Date.now()) {
    return Promise.resolve(cached.page)
  }
  if (cached?.request) {
    return cached.request
  }

  const entry = {
    page: null,
    expiresAt: 0,
    request: null
  }
  const request = axios
    .get(LABEL_API, {
      params: { ...pageParams }
    })
    .then((data) => {
      const page = labelPage(data, 0)
      if (defaultLabelCache.get(cacheKey) === entry) {
        defaultLabelCache.set(cacheKey, {
          page,
          expiresAt: Date.now() + LABEL_CACHE_TTL,
          request: null
        })
      }
      return page
    })
    .catch((error) => {
      if (defaultLabelCache.get(cacheKey) === entry) {
        defaultLabelCache.delete(cacheKey)
      }
      throw error
    })

  entry.request = request
  defaultLabelCache.set(cacheKey, entry)
  return request
}

export async function getLabelPage(axios, cacheKey, { search, name, offset = 0, signal } = {}) {
  if (!search && !name && !offset) {
    return getDefaultLabelPage(axios, cacheKey)
  }
  const data = await axios.get(LABEL_API, {
    params: {
      ...pageParams,
      offset,
      ...(search && { search }),
      ...(Array.isArray(name) ? { name__in: name.join(',') } : name && { name })
    },
    signal
  })
  return labelPage(data, offset)
}

// The filter uses one wildcard per key. Binding always needs concrete
// labels, including selections outside the currently loaded page.
export function labelIdentity({ name, value }) {
  return JSON.stringify([name, value])
}

const checkedFirst = (a, b) => Number(b.checked) - Number(a.checked)

export function labelOptions({ labels, selected, query, binding, palettes, t }) {
  const term = query.trim().toLocaleLowerCase()
  const matches = (text) => String(text).toLocaleLowerCase().includes(term)
  const checked = new Set(selected.map(labelIdentity))
  const groups = new Map()
  const unique = new Map()
  // A restored selection can belong to a page that has not loaded yet.
  for (const label of binding ? [...selected, ...labels] : [...labels, ...selected]) {
    const { name, value } = label
    if (!name || value == null || value === '') continue
    if (!binding && value === '*') {
      if (!groups.has(name)) groups.set(name, [])
      continue
    }
    const id = labelIdentity(label)
    if (unique.has(id)) continue
    const option = { id, label, title: name + ': ' + value, checked: checked.has(id) }
    unique.set(id, option)
    if (binding) continue
    if (!groups.has(name)) groups.set(name, [])
    groups.get(name).push(option)
  }
  if (binding) {
    const options = [...unique.values()].filter(
      ({ label }) => matches(label.name) || matches(label.value)
    )
    return options.length ? [{ id: 'binding', options }] : []
  }
  // Group before filtering. Searching for one value must not collapse a
  // multi-value name or change the colors of its swatch.
  const result = []
  for (const [name, all] of groups) {
    const matchesKey = matches(name)
    const values = matchesKey ? all : all.filter(({ label }) => matches(label.value))
    if (!values.length && !matchesKey) continue
    const label = { name, value: '*' }
    const key = {
      id: 'key:' + name,
      label,
      title: labelTitle(t, name),
      group: true,
      checked: checked.has(labelIdentity(label))
    }
    if (key.checked) {
      for (const option of values) option.checked = true
    }
    // Keep the palette in catalog order even when a value moves to the front.
    const colors = palettes?.get(name) || all.map(({ label }) => label.color)
    const inline = all.length === 1 && colors.length === 1
    values.sort(checkedFirst)
    result.push({
      id: name,
      inline,
      key,
      colors,
      checked: key.checked || values[0]?.checked === true,
      options: inline ? values : [key, ...values],
      first: matchesKey ? key : values[0]
    })
  }
  return result.sort(checkedFirst)
}

// A sorted page can end partway through a name. A server-side value
// search can also hide siblings. Only look up those incomplete palettes,
// in bounded batches, without adding extra rows to the displayed page.
export async function completeLabelPalettes(
  axios,
  cacheKey,
  page,
  { search, selected, palettes, signal }
) {
  const term = search.toLocaleLowerCase()
  const names = new Set(page.labels.map((item) => item.name))
  const missing = new Set()
  if (page.next != null) missing.add(page.labels.at(-1)?.name)
  if (term) {
    for (const name of names) {
      if (name && !name.toLocaleLowerCase().includes(term)) missing.add(name)
    }
  } else if (page.next != null) {
    for (const item of selected) if (!names.has(item.name)) missing.add(item.name)
  }
  const pending = [...missing].filter((name) => name && !palettes.has(name))
  // Label names are at most 64 characters. Keep encoded URLs small.
  for (let i = 0; i < pending.length; i += 10) {
    const batch = pending.slice(i, i + 10)
    const colors = new Map(batch.map((name) => [name, []]))
    let offset = 0
    while (offset != null) {
      const result = await getLabelPage(axios, cacheKey, {
        name: batch.length === 1 ? batch[0] : batch,
        offset,
        signal
      })
      if (signal.aborted) return
      for (const label of result.labels) colors.get(label.name)?.push(label.color)
      offset = result.next
    }
    for (const [name, palette] of colors) if (palette.length) palettes.set(name, palette)
  }
}

// Selecting or unchecking a whole key can involve values on unseen pages.
export async function labelsForKey(axios, cacheKey, name, signal) {
  const cached = defaultLabelCache.get(cacheKey)
  if (cached?.page && cached.page.next == null && cached.expiresAt > Date.now()) {
    return cached.page.labels.filter((label) => label.name === name)
  }
  const values = new Map()
  let offset = 0
  while (offset != null) {
    const page = await getLabelPage(axios, cacheKey, { name, offset, signal })
    for (const label of page.labels) {
      if (label.name === name) values.set(label.value, label)
    }
    offset = page.next
  }
  return [...values.values()]
}

function uniqueColors(colors) {
  const fallback = 'var(--el-text-color-placeholder)'
  return [
    ...new Set(
      colors.map((color) =>
        typeof color === 'string' && CSS.supports('color', color)
          ? labelHex(color) || color.trim().toLowerCase()
          : fallback
      )
    )
  ]
}

// A group with different colors has no single label color of its own.
export function labelGroupColor(colors) {
  const palette = uniqueColors(colors)
  return palette.length === 1 ? palette[0] : null
}

export function labelPalette(colors) {
  const palette = uniqueColors(colors)
  if (palette.length < 2) return palette[0] || 'var(--el-text-color-placeholder)'
  const sector = 100 / palette.length
  const stops = palette.map((color, i) => color + ' ' + i * sector + '% ' + (i + 1) * sector + '%')
  return 'conic-gradient(' + stops.join(', ') + ')'
}

export function clearLabelPage(cacheKey) {
  defaultLabelCache.delete(cacheKey)
}
