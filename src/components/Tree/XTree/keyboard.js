import { nextTick } from 'vue'

const ROW_TARGET = '.el-tree-node, .x-tree__node-toggle'
const ROW_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter', ' ']

function clearHover({ currentTarget: viewport }) {
  if (!viewport.classList.contains('is-keyboard')) return
  viewport.classList.remove('is-keyboard')
  viewport.querySelector('.is-keyboard-hover')?.classList.remove('is-keyboard-hover')
}

function showHover(viewport, row) {
  viewport.classList.add('is-keyboard')
  row.classList.add('is-keyboard-hover')
}

function expandArrow(row) {
  const arrow = row.querySelector('.el-tree-node__expand-icon')
  if (
    arrow?.classList.contains('is-leaf') &&
    !row.parentElement.classList.contains('x-tree-node--loadable')
  ) {
    return null
  }
  return arrow
}

export const treeRowProps = {
  onClickCapture(event) {
    // Both renderers select the row before emitting node-click. Route blank
    // space on a branch through the chevron so expansion preserves selection.
    const { target } = event
    if (!target.matches('.el-tree-node, .el-tree-node__content, .x-tree__node')) return
    const row = target.closest('.el-tree-node').firstElementChild
    const arrow = expandArrow(row)
    if (!arrow) return
    event.stopPropagation()
    arrow.click()
  },
  onFocusin({ currentTarget: viewport, target }) {
    if (!target.matches(ROW_TARGET)) return
    const row = target.closest('.el-tree-node').firstElementChild
    if (target.matches(':focus-visible') || !row.matches(':hover')) showHover(viewport, row)
  },
  onFocusout(event) {
    // Keep row actions visible while Tab moves focus from the label to an action.
    if (event.relatedTarget?.closest?.('.is-keyboard-hover')) return
    clearHover(event)
  },
  onPointerdown: clearHover,
  onPointermove: clearHover
}

function focusRow(viewport, row) {
  row.parentElement.focus({ preventScroll: true })
  showHover(viewport, row)
  // The parent treeitem also contains its descendants in the non-virtual tree.
  row.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

function nextRow(rows, current, key, enabled) {
  const step = key === 'ArrowUp' || key === 'End' ? -1 : 1
  let index = current + step
  if (key === 'Home') index = 0
  if (key === 'End') index = rows.length - 1
  for (; rows[index]; index += step) {
    if (enabled(rows[index])) return rows[index]
  }
}

// A virtual list keeps only the viewport and a few adjacent rows mounted.
async function focusVirtualRow(tree, viewport, id) {
  tree.scrollToNode(id)
  await nextTick()
  const row = viewport.querySelector(
    `.el-tree-node[data-key="${CSS.escape(String(id))}"] > .el-tree-node__content`
  )
  if (row) focusRow(viewport, row)
}

// Inserting a page above the focused row can replace its DOM element.
export function updateVirtualRows(vm, rows = vm.treeData) {
  const { tree, treeViewport } = vm.$refs
  const focused = treeViewport?.querySelector('.is-keyboard-hover')?.parentElement
  tree?.setData(rows)
  if (!focused) return
  const id = focused.dataset.key
  nextTick(() => {
    if (
      !focused.isConnected &&
      treeViewport.isConnected &&
      document.activeElement === document.body
    ) {
      focusVirtualRow(tree, treeViewport, id)
    }
  })
}

export function navigateTree(event, vm) {
  const { target, key } = event
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    !ROW_KEYS.includes(key)
  ) {
    return
  }

  const viewport = vm.$refs.treeViewport
  if (viewport.contains(target) && !target.matches(ROW_TARGET)) return
  const hovered =
    !viewport.classList.contains('is-keyboard') &&
    viewport.querySelector('.el-tree-node__content:hover')
  const item = hovered?.parentElement || target.closest('.el-tree-node')
  // An open node filter forwards Up and Down while its trigger still has focus.
  if (!item && (target === document.body || !['ArrowUp', 'ArrowDown'].includes(key))) return

  // Handle the event before el-tree's native left/right handler clicks the row.
  event.preventDefault()
  event.stopPropagation()
  if (!item) return moveFocus(vm, viewport, null, key === 'ArrowUp' ? 'End' : 'Home')
  const row = item.firstElementChild
  if (['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(key)) {
    return moveFocus(vm, viewport, row, key)
  }
  if (hovered) focusRow(viewport, row)
  if (key === 'Enter' || key === ' ') {
    if (!event.repeat && !row.querySelector('.x-tree__node.is-disabled')) {
      row.querySelector('.x-tree__node-toggle')?.click()
    }
    return
  }
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    showHover(viewport, row)
    const expand = key === 'ArrowRight'
    const arrow = expandArrow(row)
    // The virtual renderer keeps the chevron closed while children load.
    const expanded = vm.useVirtualTree
      ? vm.expandedNodeIds.has(item.dataset.key)
      : item.classList.contains('is-expanded')
    if (expanded === expand || !arrow) return
    if (expand && row.querySelector('[aria-busy="true"]')) return
    arrow.click()
    return
  }
}

function moveFocus(vm, viewport, row, key) {
  const rows = Array.from(viewport.querySelectorAll('.el-tree-node__content'))
  const next = nextRow(
    rows,
    rows.indexOf(row),
    key,
    (candidate) =>
      // Collapsed subtrees can still have layout until the leave transition ends.
      !candidate.parentElement.parentElement.closest('.el-tree-node:not(.is-expanded)') &&
      candidate.getClientRects().length &&
      !candidate.querySelector('.x-tree__node.is-disabled')
  )
  if (vm.useVirtualTree && (!next || key === 'Home' || key === 'End')) {
    const entries = vm.expandedTreeRowEntries
    const id = row?.parentElement.dataset.key
    const index = id == null ? -1 : entries.findIndex(({ node }) => String(node.id) === id)
    const entry = nextRow(entries, index, key, ({ node }) => !vm.isNodeDisabled(node))
    if (entry) return focusVirtualRow(vm.$refs.tree, viewport, entry.node.id)
    return
  }
  if (next) focusRow(viewport, next)
}
