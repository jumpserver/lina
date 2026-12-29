// A formatter may truncate the text next to an icon before the outer cell overflows.
const BODY_CELL = '.el-table__body td.el-table__cell > .cell'
const CELL_SELECTOR = `${BODY_CELL}, ${BODY_CELL} :is(.cell-tag-strip, .copyable__text, .platform-name, .cellValue, .cell-actions__value)`
const CLIPPED = 'is-clipped'
const LEFT_CLIPPED = 'has-left-overflow'
const SCROLLED_END = 'is-scrolled-end'
const OWNED_HINT = 'clippedTitle'
// Interactive or decorated content provides its own affordances and hover text.
const RICH_CONTENT =
  '[title], button, a, input, .el-tag, .el-tooltip__trigger, .el-switch, .cell-tag-strip, .secret-viewer'

function readCellState(cell) {
  const overflow = cell.scrollWidth - cell.clientWidth
  const clipped = overflow > 1
  const offset = cell.scrollLeft
  return {
    cell,
    clipped,
    leftClipped: clipped && offset >= 1,
    atEnd: clipped && offset >= overflow - 1,
    text:
      clipped &&
      !cell.matches?.('.cell-tag-strip, .el-tooltip') &&
      !cell.querySelector(RICH_CONTENT)
        ? cell.textContent.trim()
        : ''
  }
}

function writeCellState({ cell, clipped, leftClipped, atEnd, text }, tooltip) {
  cell.classList.toggle(CLIPPED, clipped)
  cell.classList.toggle(LEFT_CLIPPED, leftClipped)
  cell.classList.toggle(SCROLLED_END, atEnd)
  // Element Plus owns the cell DOM. Bind the shared directive only on clipped
  // values, and release it when a resize or data refresh makes the text fit.
  const bound = OWNED_HINT in cell.dataset
  if (text) {
    if (tooltip) {
      const binding = {
        value: { content: text, hideOnScroll: true },
        modifiers: { verbatim: true }
      }
      if (bound) tooltip.updated(cell, binding)
      else tooltip.mounted(cell, binding)
    } else {
      cell.title = text
    }
    cell.dataset[OWNED_HINT] = ''
  } else if (bound) {
    if (tooltip) tooltip.beforeUnmount(cell)
    else cell.removeAttribute('title')
    delete cell.dataset[OWNED_HINT]
  }
}

export function updateCellOverflow(cell, tooltip) {
  writeCellState(readCellState(cell), tooltip)
}

export function markClippedCells(root, tooltip) {
  if (!root) return
  // Read every size before writing, so marking a page costs one layout.
  const states = Array.from(root.querySelectorAll(CELL_SELECTOR), readCellState)
  states.forEach((state) => writeCellState(state, tooltip))
}
