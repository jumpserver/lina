const MAX_CONTENT_WIDTH = 360
const MAX_SAMPLE_ROWS = 15

// Match the resize handle used by Element Plus and keep it out of column reordering.
export function isColumnResizeEdge(event, header) {
  if (!header || typeof event.clientX !== 'number') return false
  if (event.target?.closest('.last-column-resize')) return true
  const { right, width } = header.getBoundingClientRect()
  const distance = right - event.clientX
  return width > 12 && distance >= 0 && distance < 8
}

function getGroupContentWidth(cell, selector) {
  const group = cell?.querySelector(selector)
  if (!group) {
    return 0
  }
  const style = getComputedStyle(cell)
  return Math.ceil(
    group.getBoundingClientRect().width +
      (Number.parseFloat(style.paddingLeft) || 0) +
      (Number.parseFloat(style.paddingRight) || 0) +
      8
  )
}

function getCellContentWidth(cell, range) {
  const style = getComputedStyle(cell)
  let width = Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight)
  const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    if (!walker.currentNode.textContent.trim()) {
      continue
    }
    // Sum text fragments so wrapped cells and ellipsized links can both expand
    // without treating the current block width as a minimum.
    range.selectNodeContents(walker.currentNode)
    for (const rect of range.getClientRects()) {
      width += rect.width
    }
  }

  for (const element of cell.querySelectorAll('img, svg, .fa, .el-tag')) {
    const elementStyle = getComputedStyle(element)
    if (element.classList.contains('el-tag')) {
      width +=
        (Number.parseFloat(elementStyle.paddingLeft) || 0) +
        (Number.parseFloat(elementStyle.paddingRight) || 0) +
        2
    } else {
      width += element.getBoundingClientRect().width
    }
    width +=
      (Number.parseFloat(elementStyle.marginLeft) || 0) +
      (Number.parseFloat(elementStyle.marginRight) || 0) +
      8
  }
  return Math.ceil(width + 8)
}

export function getColumnFitWidth(header, columnId, canPin) {
  const table = header.closest('.el-table')
  const cell = header.querySelector('.cell')
  let width = getGroupContentWidth(cell, '.column-header-content')
  // Centered titles need clearance on both sides when the pin reappears.
  if (canPin) {
    width += header.classList.contains('is-center') ? 64 : 32
  }
  for (const control of cell.querySelectorAll('.caret-wrapper, .el-table__column-filter-trigger')) {
    const style = getComputedStyle(control)
    width +=
      control.getBoundingClientRect().width +
      Number.parseFloat(style.marginLeft) +
      Number.parseFloat(style.marginRight)
  }

  // Keep the divider reachable when a pinned column contains a very long value.
  let limit = Infinity
  const fixed = '.el-table-fixed-column--left, .el-table-fixed-column--right'
  if (header.matches(fixed)) {
    limit = table.clientWidth
    for (const sibling of header.parentElement.querySelectorAll(fixed)) {
      if (sibling !== header) limit -= sibling.offsetWidth
    }
    limit = Math.max(width, limit)
  }

  // An explicit fit measures every rendered row, including fixed-width columns
  // and values beyond the sample and width limits used for initial layout.
  const range = document.createRange()
  for (const bodyCell of table.querySelectorAll(`td.${columnId} > .cell`)) {
    width = Math.max(width, getCellContentWidth(bodyCell, range))
    if (width >= limit) return Math.ceil(limit)
  }
  return Math.ceil(width)
}

// Keep the first visible data column in place when fields to its left change.
export function captureColumnScroll(root) {
  const viewport = root?.querySelector('.el-table__body-wrapper .el-scrollbar__wrap')
  if (!viewport?.scrollLeft) return

  if (viewport.scrollLeft + viewport.clientWidth >= viewport.scrollWidth - 1) {
    return () => {
      viewport.scrollLeft = viewport.scrollWidth
    }
  }

  let left = viewport.getBoundingClientRect().left
  for (const header of viewport.querySelectorAll('.el-table__body-header > tr > th')) {
    const rect = header.getBoundingClientRect()
    if (header.classList.contains('el-table-fixed-column--left')) {
      left = Math.max(left, rect.right)
    } else if (rect.right > left && !header.classList.contains('el-table-fixed-column--right')) {
      return () => {
        if (header.isConnected) {
          viewport.scrollLeft += header.getBoundingClientRect().left - rect.left
        }
      }
    }
  }
}

export function getRenderedColumnWidths(root, columns) {
  const table = root?.querySelector('.el-table')
  if (!table?.offsetWidth) {
    return {}
  }
  const adaptiveColumns = new Map(
    columns.filter((col) => col.fitWidth !== false).map((col) => [col.prop, col])
  )
  // Always measure the same leading rows, regardless of page size or scroll position.
  const body = table.querySelector('.el-table__body > tbody')
  const rows = Array.prototype.slice.call(body?.rows || [], 0, MAX_SAMPLE_ROWS)
  const widths = {}
  const range = document.createRange()
  for (const header of table.querySelectorAll(
    '.el-table__header-wrapper th, .el-table__body-header th'
  )) {
    const prop = header.querySelector('[data-column-prop]')?.dataset.columnProp
    const col = adaptiveColumns.get(prop)
    const columnClass = Array.from(header.classList).find((name) =>
      /^el-table_\d+_column_\d+$/.test(name)
    )
    if (!col || !columnClass) {
      continue
    }
    const isActions = prop === 'actions'
    let width = isActions
      ? getGroupContentWidth(header.querySelector('.cell'), '.column-header-content')
      : 0
    for (const row of rows) {
      const cell = row.querySelector(`td.${columnClass} > .cell`)
      if (cell) {
        // Measure the whole button group, including button padding and gaps.
        const cellWidth = isActions
          ? getGroupContentWidth(cell, '.table-actions-group')
          : getCellContentWidth(cell, range)
        width = Math.max(width, cellWidth)
      }
    }
    // Bound unusually long values so one row cannot dominate the entire table.
    widths[prop] = isActions
      ? width
      : Math.min(width, Number.parseFloat(col.contentMaxWidth) || MAX_CONTENT_WIDTH)
  }
  return widths
}

// A long value may use spare space, but should not push other columns under the
// pinned actions. Only reclaim the part above each text column's configured minimum.
export function fitTextColumnWidths(columns, minimums, resized, availableWidth, floors = {}) {
  let widths = columns.map((column) => Number.parseFloat(column.width) || 0)
  const shrink = (room) => {
    const overflow = widths.reduce((sum, width) => sum + width, 0) - availableWidth
    const total = room.reduce((sum, width) => sum + width, 0)
    if (overflow <= 0 || !total) return widths
    // Round cumulative shares to avoid a one-pixel scrollbar on odd container widths.
    const ratio = Math.min(1, overflow / total)
    let used = 0
    return widths.map((width, index) => {
      const before = Math.round(used * ratio)
      used += room[index]
      return width - (Math.round(used * ratio) - before)
    })
  }
  const canShrink = (col) => !col.fixed && col.fitWidth !== false && !resized[col.prop]

  widths = shrink(
    columns.map((col, index) => {
      const min = Number.parseFloat(minimums[col.prop])
      if (!min || !canShrink(col) || !col.shrinkToFit) {
        return 0
      }
      return Math.max(0, widths[index] - min)
    })
  )

  // Default minimums are generous type estimates (for example 180px for any
  // custom cell). When they still overflow, let every flexible column give back
  // the space its header and rendered values do not use before scrolling.
  return shrink(
    columns.map((col, index) => {
      const floor = Number.parseFloat(floors[col.prop])
      if (!floor || !canShrink(col)) {
        return 0
      }
      return Math.max(0, widths[index] - floor)
    })
  )
}
