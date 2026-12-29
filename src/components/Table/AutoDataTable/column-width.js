const MAX_CONTENT_WIDTH = 360
const MAX_SAMPLE_ROWS = 15
const RESIZE_DISTANCE = 8

// Element Plus defaults to 48px. The header may be narrower during mount,
// so use the same configured width for the preview and the first column fit.
export function getSelectionColumnWidth(config, attrs = {}) {
  if (config.isTree) {
    const first = config.columns?.[0]
    return first?.type === 'selection' ? Number.parseFloat(first.width) || 48 : 0
  }
  const enabled = attrs['has-selection'] ?? attrs.hasSelection ?? config.hasSelection ?? true
  if (!enabled) return 0
  const width = attrs['selection-width'] ?? attrs.selectionWidth ?? config.selectionWidth
  return Number.parseFloat(width) || 48
}

// Match the resize handle used by Element Plus and keep it out of column reordering.
export function isColumnResizeEdge(event, header) {
  if (!header || typeof event.clientX !== 'number') return false
  if (event.target?.closest('.last-column-resize')) return true
  const { right, width } = header.getBoundingClientRect()
  const distance = right - event.clientX
  return width > 12 && distance >= 0 && distance < RESIZE_DISTANCE
}

// A shared edge always belongs to the column on its left, even when approached from the right.
export function getColumnDivider(event, table) {
  const cell = event.target.closest('th.el-table__cell')
  if (!cell || cell.closest('.el-table') !== table) return

  const rect = cell.getBoundingClientRect()
  const left = event.clientX - rect.left
  const right = rect.right - event.clientX
  const previous = cell.previousElementSibling
  const hasRight = cell.matches('.is-column-resizable-header:not(:last-child)')
  const hasLeft =
    (!hasRight || left < right) &&
    previous?.classList.contains('is-column-resizable-header') &&
    // Horizontal scrolling can place a fixed column over its neighbour.
    Math.abs(previous.getBoundingClientRect().right - rect.left) < 1
  if (!hasLeft && !hasRight) return

  const handle = event.target.closest('.column-resize-handle')
  const active = handle
    ? handle.classList.contains(hasLeft ? 'is-start' : 'is-end')
    : (hasLeft ? left : right) < RESIZE_DISTANCE &&
      !event.target.closest('button, .column-help-tip-icon, .el-table__column-filter-trigger')
  return { header: hasLeft ? previous : cell, active }
}

function getGroupContentWidth(cell, selector, extra = 8) {
  const group = cell?.querySelector(selector)
  if (!group) {
    return 0
  }
  const style = getComputedStyle(cell)
  return Math.ceil(
    group.getBoundingClientRect().width +
      (Number.parseFloat(style.paddingLeft) || 0) +
      (Number.parseFloat(style.paddingRight) || 0) +
      extra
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

// The outer label can already be clipped. Measure the uncut title and the
// controls that share its line, including those only painted on hover.
export function getColumnMinWidth(header) {
  const cell = header.querySelector('.cell')
  if (!cell) return 30
  let width = getGroupContentWidth(cell, '.column-header-content', 0)
  // The last pinned column has a divider inside its measured width.
  const headerStyle = getComputedStyle(header)
  width +=
    Number.parseFloat(headerStyle.borderLeftWidth) + Number.parseFloat(headerStyle.borderRightWidth)
  const controls = '.caret-wrapper, .column-pin-button, .el-table__column-filter-trigger'
  for (const control of cell.querySelectorAll(controls)) {
    const style = getComputedStyle(control)
    width +=
      control.getBoundingClientRect().width +
      Number.parseFloat(style.marginLeft) +
      Number.parseFloat(style.marginRight)
  }
  return Math.max(30, Math.ceil(width))
}

// After selection and actions, reserve a third of the data viewport for
// horizontal scrolling. With no scrolling columns the pins can use it all.
function pinnedWidthBudget(width, hasScrollable) {
  return hasScrollable ? Math.floor((width * 2) / 3) : width
}

// Clamp only the rendered copies. Saved widths still apply on a wider screen
// or after unpinning. Keep small columns intact before sharing the remainder.
export function fitPinnedColumns(columns, availableWidth) {
  const pinned = columns.filter((col) => col.pinState?.pinned)
  if (!pinned.length) return
  for (const col of columns) {
    if (col.fixed && !col.pinState?.pinned) availableWidth -= Number.parseFloat(col.width) || 0
  }
  let budget = pinnedWidthBudget(
    availableWidth,
    columns.some((col) => !col.fixed)
  )
  pinned.sort((a, b) => Number.parseFloat(a.width) - Number.parseFloat(b.width))
  pinned.forEach((col, index) => {
    const limit = Math.max(30, Math.floor(budget / (pinned.length - index)))
    const width = Math.min(Number.parseFloat(col.width) || limit, limit)
    col.width = `${width}px`
    budget -= width
  })
}

// A drag or double click should only move the chosen divider.
export function getColumnWidthLimit(header) {
  const fixed = '.el-table-fixed-column--left, .el-table-fixed-column--right'
  if (!header.matches(fixed)) return Infinity
  const viewport = header.closest('.el-scrollbar__wrap') || header.closest('.el-table')
  let available = viewport.clientWidth
  let otherPins = 0
  let hasScrollable = false
  for (const cell of header.parentElement.cells) {
    if (cell === header) continue
    if (!cell.matches(fixed)) hasScrollable = true
    else if (cell.classList.contains('is-pinned-column')) otherPins += cell.offsetWidth
    else available -= cell.offsetWidth
  }
  return Math.max(30, pinnedWidthBudget(available, hasScrollable) - otherPins)
}

// At the right scroll limit, shrinking the table would also shrink scrollLeft
// and cancel the divider's movement. Let the trailing spacer take up that slack.
const RESIZE_SCROLL_OFFSET = '--column-resize-scroll-offset'

function reserveColumnScroll(body) {
  const viewport = body.closest('.el-scrollbar__wrap')
  if (viewport?.scrollLeft > 0) {
    viewport.style.setProperty(RESIZE_SCROLL_OFFSET, `${Math.ceil(viewport.scrollLeft)}px`)
  }
}

// Keep the final position on release, then reclaim space as the user scrolls back.
export function releaseColumnScroll(viewport) {
  const offset = Number.parseFloat(viewport.style.getPropertyValue(RESIZE_SCROLL_OFFSET))
  if (!offset) return
  const left = Math.ceil(viewport.scrollLeft)
  if (left >= offset) return
  if (left <= 0) viewport.style.removeProperty(RESIZE_SCROLL_OFFSET)
  else viewport.style.setProperty(RESIZE_SCROLL_OFFSET, `${left}px`)
}

// AutoDataTable renders its header and rows in one fixed-layout table. Updating
// the colgroup previews every row without re-rendering cell components on each frame.
export function getColumnWidthPreview(header, startWidth) {
  const body = header.closest('table.el-table__body')
  const col = body?.querySelector('colgroup')?.children[header.cellIndex]
  if (!col?.style.width || header.colSpan !== 1) return
  reserveColumnScroll(body)
  // Element Plus must also move the sticky offsets of any following pinned columns.
  if (
    header.nextElementSibling?.matches('.el-table-fixed-column--left') ||
    header.matches('.el-table-fixed-column--right')
  ) {
    return
  }

  const initialWidth = Number.parseFloat(body.style.width) || body.getBoundingClientRect().width
  return (width) => {
    col.style.width = `${width}px`
    body.style.width = `${initialWidth + width - startWidth}px`
  }
}

export function getColumnFitWidth(header, columnId) {
  const table = header.closest('.el-table')
  const limit = getColumnWidthLimit(header)
  let width = Math.min(getColumnMinWidth(header) + 8, limit)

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

export function getRenderedColumnWidths(root, columns, resized = {}) {
  const contentWidths = {}
  const headerWidths = {}
  const table = root?.querySelector('.el-table')
  if (!table?.offsetWidth) {
    return { contentWidths, headerWidths }
  }
  const columnsByProp = new Map(columns.map((col) => [col.prop, col]))
  // Always measure the same leading rows, regardless of page size or scroll position.
  const body = table.querySelector('.el-table__body > tbody')
  const rows = Array.prototype.slice.call(body?.rows || [], 0, MAX_SAMPLE_ROWS)
  const range = document.createRange()
  for (const header of table.querySelectorAll(
    '.el-table__header-wrapper th, .el-table__body-header th'
  )) {
    const prop = header.querySelector('[data-column-prop]')?.dataset.columnProp
    const col = columnsByProp.get(prop)
    const columnClass = Array.from(header.classList).find((name) =>
      /^el-table_\d+_column_\d+$/.test(name)
    )
    if (!col || !columnClass) {
      continue
    }
    // Auto-fit leaves a little breathing room. Explicit widths can go down
    // to the title itself, even when restoring a preference in another locale.
    if (
      col.fitWidth !== false ||
      resized[prop] ||
      col.pinState?.visible ||
      col.sortable ||
      header.querySelector('.el-table__column-filter-trigger')
    ) {
      headerWidths[prop] = getColumnMinWidth(header) + (resized[prop] ? 0 : 8)
    }
    if (col.fitWidth === false) continue
    const isActions = prop === 'actions'
    let width = 0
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
    contentWidths[prop] = isActions
      ? width
      : Math.min(width, Number.parseFloat(col.contentMaxWidth) || MAX_CONTENT_WIDTH)
  }
  return { contentWidths, headerWidths }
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
