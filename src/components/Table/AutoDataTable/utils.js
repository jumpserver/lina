import i18n from '@/i18n/i18n'
import { h } from 'vue'
import { toSentenceCase } from '@/utils/common/index'

import {
  ActionsFormatter,
  ArrayFormatter,
  ChoicesFormatter,
  CopyableFormatter,
  DateFormatter,
  DetailFormatter,
  DisplayFormatter,
  ObjectRelatedFormatter
} from '@/components/Table/TableFormatters'
import LabelsFormatter from '@/components/Table/TableFormatters/LabelsFormatter.vue'
import { getDisplayValue } from '@/components/Table/TableFormatters/displayValue'
import { isBooleanField } from '@/components/Table/TableFormatters/booleanColumn'
import { columnMultiLookup } from '../columnFilters.js'

const textDisplayWidthCache = new Map()
const primaryColumnNames = ['id', 'name']
const idColumnPattern = /(?:^|_)id$/
const compactColumnWidth = {
  min: 120,
  max: 180
}
const defaultActionColumnWidth = '110px'
const expandColumnWidth = '48px'
const indexColumnWidth = '80px'

function getColumnName(column) {
  return typeof column === 'object' ? column?.prop : column
}

function applyIdFormatter(col) {
  // Keep links, secret viewers and action columns that also use an ID property.
  if (!col.formatter && !col.type && idColumnPattern.test(col.prop)) {
    col.formatter = CopyableFormatter
  }
}

function getPlainTextValue(row, prop, cellValue) {
  if (prop === 'labels' && Array.isArray(cellValue)) {
    return cellValue
      .map((label) => {
        if (!label || typeof label !== 'object') {
          return getDisplayValue(label)
        }
        const name = getDisplayValue(label.name)
        const value = getDisplayValue(label.value)
        return [name, value].filter(Boolean).join(': ')
      })
      .filter(Boolean)
      .join(', ')
  }

  const displayValue = row?.[`${prop}_display`]
  const value = displayValue === undefined ? cellValue : displayValue
  if (typeof value === 'boolean') {
    return i18n.t(value ? 'Yes' : 'No')
  }
  return getDisplayValue(value)
}

function PlainTextFormatter(row, column, cellValue) {
  const prop = column?.property || column?.prop || ''
  return h('span', getPlainTextValue(row, prop, cellValue) || '-')
}

export function orderActionColumn(columns, position = 'end') {
  const actionColumn = columns.find((column) => getColumnName(column) === 'actions')
  if (!actionColumn) {
    return columns
  }

  const otherColumns = columns.filter((column) => column !== actionColumn)
  return position === 'start' ? [actionColumn, ...otherColumns] : [...otherColumns, actionColumn]
}

export function orderPrimaryColumns(columns, names = primaryColumnNames) {
  const getColumnName = (column) => (typeof column === 'object' ? column?.prop : column)
  return [
    ...names.flatMap((name) => columns.filter((column) => getColumnName(column) === name)),
    ...columns.filter((column) => !names.includes(getColumnName(column)))
  ]
}

export function getTextDisplayWidth(value) {
  const text = String(value ?? '')
  const cachedWidth = textDisplayWidthCache.get(text)
  if (cachedWidth !== undefined) {
    return cachedWidth
  }

  const width = Array.from(text).reduce((total, char) => {
    return total + (/[^\u0000-\u00ff]/.test(char) ? 13 : 7)
  }, 0)
  if (textDisplayWidthCache.size >= 2000) {
    textDisplayWidthCache.clear()
  }
  textDisplayWidthCache.set(text, width)
  return width
}

export function getColumnHeaderWidth(col) {
  if (!col?.label) {
    return 0
  }
  return Math.ceil(getTextDisplayWidth(col.label) + 100)
}

// The narrowest width that still fits a header's title, sort/filter controls
// and the pin that appears on hover. Unlike the preferred width above, it has
// no spare room and is only used when columns must shrink to avoid scrolling.
export function getColumnHeaderFloorWidth(col) {
  if (!col?.label) {
    return 0
  }
  const cellHorizontalPadding = 24
  const sortWidth = col.sortable ? 24 : 0
  const filterWidth = col.filters?.length || col.remoteFilter || col.prop === 'labels' ? 18 : 0
  const helpTipWidth = col.helpTip ? 18 : 0
  const pinWidth = 32
  return Math.ceil(
    getTextDisplayWidth(col.label) +
      cellHorizontalPadding +
      sortWidth +
      filterWidth +
      helpTipWidth +
      pinWidth +
      8
  )
}

export function getBooleanColumnWidth(col) {
  const cellHorizontalPadding = 29
  const filterWidth = col?.filters?.length ? 18 : 0
  const sortWidth = col?.sortable ? 24 : 0
  const helpTipWidth = col?.helpTip ? 18 : 0
  const pinWidth = 32
  const extraSpacing = 10
  return Math.min(
    compactColumnWidth.max,
    Math.max(
      compactColumnWidth.min,
      Math.ceil(
        getTextDisplayWidth(col?.label) +
          cellHorizontalPadding +
          filterWidth +
          sortWidth +
          helpTipWidth +
          pinWidth +
          extraSpacing
      )
    )
  )
}

export function isAmountColumn(col) {
  const formatterName = col?.formatter?.name || col?.formatter?.__name || ''
  return (
    formatterName === 'AmountFormatter' || /(?:^|[._])(amount|count)$/.test(String(col?.prop || ''))
  )
}

export function getAmountColumnWidth(col) {
  // Counts are short numbers, so the header decides the width. Use the tight
  // header width instead of the generous text estimate meant for free text.
  return Math.min(compactColumnWidth.max, Math.max(100, getColumnHeaderFloorWidth(col)))
}

export class TableColumnsGenerator {
  constructor(config, meta, filters = {}) {
    this.config = config
    this.meta = meta
    this.filters = filters
  }

  // dynamicActionWidth() {
  //   console.log(i18n.locale)
  //   if (i18n.locale === 'zh-hans' || i18n.locale === 'zh-hant') {
  //     return '100px'
  //   }

  //   if (i18n.locale === 'ja' || i18n.locale === 'ko') {
  //     return '120px'
  //   }

  //   return '160px'
  // }

  generateColumns() {
    const config = { ...this.config }
    let columns = []
    const allColumnNames = Object.entries(this.meta)
      .filter(([name, meta]) => !meta['write_only'])
      .map(([name, meta]) => name)
      .concat(config.columnsExtra || [])

    let configColumns = config.columns || allColumnNames
    const columnsExclude = config.columnsExclude || []
    const columnsAdd = config.columnsAdd || []
    const configuredColumnNames = new Set(
      configColumns.map((column) => (typeof column === 'object' ? column?.prop : column))
    )
    const primaryColumns = primaryColumnNames.filter(
      (name) => this.meta[name] && !this.meta[name].write_only && !configuredColumnNames.has(name)
    )
    configColumns = primaryColumns.concat(configColumns, columnsAdd)
    configColumns = configColumns.filter((item) => !columnsExclude.includes(item))

    // 解决后端 API 返回字段中包含 actions 的问题;
    const hasColumnActions = configColumns.findIndex((item) => item?.prop === 'actions') !== -1
    if (!hasColumnActions) {
      configColumns = [...configColumns.filter((i) => i !== 'actions'), 'actions']
    }
    configColumns = orderActionColumn(
      orderPrimaryColumns(configColumns, config.primaryColumnNames),
      config.actionsColumnPosition
    )

    for (let col of configColumns) {
      if (typeof col === 'object') {
        col = { ...col }
        applyIdFormatter(col)
        col = this.setPlainTextFormatterIfNeed(col)
        this.addFilterIfNeed(col)
        columns.push(this.prepareAdaptiveColumn(col))
      } else if (typeof col === 'string') {
        col = this.generateColumn(col)
        columns.push(col)
      }
    }

    columns = columns.filter((item) => {
      if (item?.showFullContent) {
        item.className = this.appendClassName(item.className, 'show-full-content')
      }
      let has = item.has
      if (has === undefined) {
        has = true
      } else if (typeof has === 'function') {
        has = has()
      }
      return has
    })

    return columns
  }

  updateLabelIfNeed(col) {
    if (!col.label) {
      return col
    }
    col.label = col.label.replace(' Amount', '').replace(' amount', '').replace('数量', '')
    if (col.label.startsWith('Is ')) {
      col.label = col.label.replace('Is ', '')
    }
    col.label = toSentenceCase(col.label)
    return col
  }

  generateColumn(name) {
    const colMeta = this.meta[name] || {}
    const customMeta = this.config.columnsMeta ? this.config.columnsMeta[name] : {}
    let col = { prop: name, label: colMeta.label }

    col = this.generateColumnByType(colMeta.type, col, colMeta)
    col = this.generateColumnByName(name, col)
    col = this.setDefaultFormatterIfNeed(col)
    col = Object.assign(col, customMeta)
    // AutoDataTable measures the rendered text, including values beside buttons.
    // Only custom tooltip renderers need Element Plus's separate overflow popper.
    if (!col.tooltipFormatter) delete col.showOverflowTooltip
    col = this.addFilterIfNeed(col)
    col = this.addOrderingIfNeed(col)
    col = this.updateLabelIfNeed(col)
    col = this.setPlainTextFormatterIfNeed(col)
    col = this.prepareAdaptiveColumn(col)
    return col
  }

  setPlainTextFormatterIfNeed(col) {
    if (
      !this.config.plainTextCells ||
      col?.prop === 'actions' ||
      (col.formatter === CopyableFormatter && idColumnPattern.test(col.prop))
    ) {
      return col
    }
    return {
      ...col,
      formatter: PlainTextFormatter,
      formatterArgs: {}
    }
  }

  generateColumnByName(name, col) {
    applyIdFormatter(col)
    switch (name) {
      case 'name':
        col.formatter = DetailFormatter
        col.sortable = 'custom'
        break
      case 'actions':
        col = {
          prop: 'actions',
          label: i18n.t('Actions'),
          align: 'center',
          headerAlign: 'center',
          width: defaultActionColumnWidth,
          formatter: ActionsFormatter,
          fixed: 'right',
          formatterArgs: {}
        }
        break
      case 'is_valid':
        col.label = i18n.t('Valid')
        col.formatter = ChoicesFormatter
        break
      // ReadOnlyField and SerializerMethodField have type "field" in OPTIONS.
      case 'is_active':
      case 'is_expired':
      case 'is_locked':
      case 'is_success':
      case 'is_finished':
      case 'has_secret':
      case 'is_superuser':
      case 'is_org_admin':
      case 'is_service_account':
      case 'is_otp_secret_key_bound':
      case 'mfa_enabled':
      case 'mfa_force_enabled':
      case 'can_public_key_auth':
      case 'can_ukey_auth':
      case 'is_face_code_set':
      case 'has_public_keys':
        col.formatter = ChoicesFormatter
        break
      case 'datetime':
      case 'date_start':
        col.formatter = DateFormatter
        break
      case 'labels':
        col.formatter = LabelsFormatter
        break
      case 'comment':
        col.contentMaxWidth = 300
    }
    return col
  }

  generateColumnByType(type, col, meta) {
    switch (type) {
      case 'choice':
        col.sortable = 'custom'
        col.formatter = isBooleanField(meta) ? ChoicesFormatter : DisplayFormatter
        break
      case 'labeled_choice':
        col.sortable = 'custom'
        col.formatter = ChoicesFormatter
        break
      case 'boolean':
        col.formatter = ChoicesFormatter
        break
      case 'datetime':
        col.formatter = DateFormatter
        break
      case 'object_related_field':
        col.formatter = ObjectRelatedFormatter
        break
      case 'm2m_related_field':
        col.formatter = ObjectRelatedFormatter
        break
      case 'nested object':
        col.formatter = ObjectRelatedFormatter
        break
      case 'list':
        col.formatter = ArrayFormatter
        break
      case 'json':
      case 'field':
        if (meta.child && meta.child.type === 'nested object') {
          col.formatter = ObjectRelatedFormatter
        }
        break
    }
    // this.$log.debug('Field: ', type, col.prop, col)
    return col
  }

  setDefaultFormatterIfNeed(col) {
    if (!col.formatter) {
      col.formatter = (row, column, cellValue) => {
        if (typeof cellValue === 'boolean') {
          return h(ChoicesFormatter, { col, row, cellValue })
        }
        let value = getDisplayValue(cellValue)
        // Keep the empty placeholder on the column's text edge, like the
        // dedicated formatters, so it lines up with the header and values.
        if ([undefined, null, ''].includes(value)) {
          value = '-'
        }
        return h('span', [value])
      }
    }
    return col
  }

  setDefaultWidthIfNeed(col) {
    if (!col || !col.label) {
      return col
    }

    // Fixed widths are deliberate. Flexible minimums must still fit the header;
    // their preferred widths are measured from the rendered page after loading.
    if (col.width != null) {
      return col
    }
    if (col.minWidth != null) {
      col.minWidth = `${Math.max(Number.parseFloat(col.minWidth) || 0, getColumnHeaderWidth(col))}px`
      return col
    }

    const formatterName = col.formatter?.name || col.formatter?.__name || ''
    let typeWidth = 140
    if (col.prop === 'name') {
      typeWidth = 180
    } else if (col.prop === 'platform' || formatterName === 'PlatformFormatter') {
      typeWidth = 160
    } else if (formatterName === 'DateFormatter') {
      typeWidth = 190
    } else if (col.prop === 'labels' || col.prop === 'protocols' || col.isCustomRender) {
      typeWidth = 180
    }

    const preferredWidth = Math.max(getColumnHeaderWidth(col), typeWidth)
    const preferredWidthPx = `${preferredWidth}px`

    col.minWidth = preferredWidthPx
    return col
  }

  appendClassName(className, value) {
    return [className, value].filter(Boolean).join(' ')
  }

  prepareAdaptiveColumn(col) {
    if (!col || typeof col !== 'object') {
      return col
    }

    const hasExplicitWidth = col.width != null

    if (Array.isArray(col.columns)) {
      col.columns = col.columns.map((item) => this.prepareAdaptiveColumn({ ...item }))
    }

    if (col.prop === 'comment' && !col.contentMaxWidth) {
      col.contentMaxWidth = 300
    }

    if (col.contentMaxWidth) {
      col.className = this.appendClassName(col.className, 'bounded-content-table-column')
    }

    if (col.prop === 'actions') {
      col.width = col.width || col.minWidth || defaultActionColumnWidth
      delete col.minWidth
      col.align = 'center'
      col.headerAlign = 'center'
      col.fixed = this.config.actionsColumnPosition === 'start' ? 'left' : 'right'
      col.fitWidth = col.fitWidth === true
      col.resizable = false
    }

    const fieldMeta = this.meta[col.prop] || {}
    const isBoolean = isBooleanField(fieldMeta)
    if (isBoolean && !col.formatter) col.formatter = ChoicesFormatter
    const isIdField = col.prop === 'id' || String(col.prop || '').includes('_id')
    const isAmountField = isAmountColumn(col)
    const isExpandColumn = col.type === 'expand'
    const isIndexColumn = col.type === 'index'
    if (isExpandColumn) {
      const configuredWidth = col.width ?? col.minWidth
      col.width = configuredWidth || expandColumnWidth
      delete col.minWidth
      col.fitWidth = false
    } else if (isIndexColumn) {
      const configuredWidth = col.width ?? col.minWidth
      col.width = configuredWidth || indexColumnWidth
      delete col.minWidth
      col.fitWidth = false
    } else if (isBoolean) {
      const configuredWidth = col.width ?? col.minWidth
      col.width = configuredWidth || `${getBooleanColumnWidth(col)}px`
      delete col.minWidth
      col.fitWidth = false
    } else if (isAmountField) {
      if (!col.formatterArgs?.preventClick || col.formatterArgs.onClick) {
        col.className = this.appendClassName(col.className, 'amount-link-column')
      }
      const configuredWidth = col.width ?? col.minWidth
      col.width = configuredWidth || `${getAmountColumnWidth(col)}px`
      delete col.minWidth
      col.fitWidth = false
    } else if (isIdField) {
      const configuredWidth = col.width ?? col.minWidth
      col.width = configuredWidth || '308px'
      delete col.minWidth
      col.fitWidth = false
    }

    if (hasExplicitWidth && col.fitWidth === undefined) {
      // Match Element Plus semantics: `width` is fixed, while `minWidth`
      // participates in filling the remaining table width.
      col.fitWidth = false
    }

    // Link and plain-text cells already support overflow. Keep custom controls at
    // their measured width unless their column explicitly opts in.
    col.shrinkToFit ??=
      !col.showFullContent &&
      (col.formatter === DetailFormatter || col.formatter === PlainTextFormatter)
    const isCompactColumn =
      col.prop === 'actions' || col.type === 'selection' || isExpandColumn || isIndexColumn
    col.isCustomRender =
      col.isCustomRender ?? Boolean(col.formatter && typeof col.formatter !== 'function')
    if (!isCompactColumn && !isBoolean && !isAmountField && !isIdField) {
      this.setDefaultWidthIfNeed(col)
    }

    if (!isCompactColumn && !col.contentMaxWidth) {
      let contentClass = 'overflow-content-table-column'
      if (col.prop !== 'name') {
        if (col.isCustomRender) {
          contentClass = 'custom-render-table-column'
        } else if (col.showFullContent) {
          contentClass = 'full-content-table-column'
        }
      }
      col.className = this.appendClassName(col.className, contentClass)
    }
    return col
  }

  addOrderingIfNeed(col) {
    // `actions` is the row action column; a backend field of the same name (e.g.
    // permission actions) must not make it sortable.
    if (col.prop && col.prop !== 'actions') {
      const column = this.meta[col.prop] || {}
      if (column.order) {
        col.sortable = 'custom'
        col['column-key'] = col.prop
      }
    }
    return col
  }

  addFilterIfNeed(col) {
    const filter = this.filters[col.prop]
    if (
      !filter ||
      filter.operators?.length === 0 ||
      col.prop === 'actions' ||
      col.filterMethod ||
      col.filters?.length
    ) {
      return col
    }

    const field = { ...this.meta[col.prop], ...filter }
    if (field.type === 'boolean') {
      col.filters = [
        { text: i18n.t('Yes'), value: true },
        { text: i18n.t('No'), value: false }
      ]
      col.sortable = false
    } else if (field.choices?.length) {
      col.filters = field.choices.map(({ label, value }) => ({
        text: label,
        value: typeof value === 'boolean' ? (value ? 'True' : 'False') : value
      }))
      col.sortable = false
    } else {
      // An empty filters array opts a relation column (e.g. roles) into the
      // existing header menu. Suggestions for other fields stay in search.
      const source =
        filter.display_options?.find((option) => option.name === 'name')?.suggestions ||
        filter.suggestions
      if (!source) return col
      const exact =
        filter.operators?.includes('exact') &&
        (source.kind === 'platform' || Array.isArray(col.filters))
      if (!exact && source.kind !== 'protocol_pairs') return col
      col.remoteFilter = { source, labels: new Map(), exactParam: filter.exact_param }
    }
    col.multiLookup =
      col.remoteFilter?.source.kind === 'protocol_pairs' &&
      filter.operators?.includes('icontains_any')
        ? 'csv'
        : columnMultiLookup(filter)
    col['column-key'] = col.prop
    return col
  }
}
