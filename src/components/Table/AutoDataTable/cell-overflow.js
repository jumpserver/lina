// Body cells stay on one line and scroll horizontally. These marks show that a
// value continues past the visible edge, without changing the cell layout.
const BODY_CELL = '.el-table__body td.el-table__cell > .cell'
// Labels and copyable text scroll independently inside an otherwise fitting cell.
export const CELL_SELECTOR = `${BODY_CELL}, ${BODY_CELL} :is(.label-wrapper, .copyable__text)`
const CLIPPED = 'is-clipped'
const LEFT_CLIPPED = 'has-left-overflow'
const SCROLLED_END = 'is-scrolled-end'
const OWNED_TITLE = 'clippedTitle'
// Interactive or decorated content provides its own affordances and hover text.
const RICH_CONTENT = '[title], button, a, input, .el-tag, .el-tooltip__trigger, .el-switch'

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
      !cell.matches?.('.label-wrapper, .copyable__text') &&
      !cell.querySelector(RICH_CONTENT)
        ? cell.textContent.trim()
        : ''
  }
}

function writeCellState({ cell, clipped, leftClipped, atEnd, text }) {
  cell.classList.toggle(CLIPPED, clipped)
  cell.classList.toggle(LEFT_CLIPPED, leftClipped)
  cell.classList.toggle(SCROLLED_END, atEnd)
  if (text) {
    cell.title = text
    cell.dataset[OWNED_TITLE] = ''
  } else if (OWNED_TITLE in cell.dataset) {
    cell.removeAttribute('title')
    delete cell.dataset[OWNED_TITLE]
  }
}

export function updateCellOverflow(cell) {
  writeCellState(readCellState(cell))
}

export function markClippedCells(root) {
  if (!root) return
  // Read every size before writing, so marking a page costs one layout.
  const states = Array.from(root.querySelectorAll(CELL_SELECTOR), readCellState)
  states.forEach(writeCellState)
}
