function pointerX(event) {
  return (event.touches?.[0] || event.changedTouches?.[0] || event).clientX
}

// Keep the rendered order untouched until drop. The insertion slot is the
// edge before the first column whose midpoint is to the right of the pointer.
export function startColumnDrag(header, event) {
  const table = header.closest('.el-table')
  const body = table.querySelector('table.el-table__body')
  const viewport = body?.closest('.el-scrollbar__wrap')
  if (!viewport) return

  const columns = Array.from(header.parentElement.cells)
    .filter((cell) => cell.classList.contains('is-column-draggable-header'))
    .map((cell) => {
      const { left, width } = cell.getBoundingClientRect()
      return {
        cell,
        prop: cell.querySelector('[data-column-prop]').dataset.columnProp,
        center: left + width / 2 + viewport.scrollLeft
      }
    })
  const from = columns.findIndex(({ cell }) => cell === header)
  let clientX = pointerX(event)
  let marker
  let frame = 0

  function getSlot(x) {
    const position = x + viewport.scrollLeft
    const next = columns.findIndex(({ center }) => position < center)
    return next < 0 ? columns.length : next
  }

  function update() {
    frame = 0
    const slot = getSlot(clientX)
    const next = columns[slot]?.cell
    const cell = next || columns.at(-1).cell
    const bottom = Math.min(
      body.getBoundingClientRect().bottom,
      viewport.getBoundingClientRect().bottom
    )
    const height = bottom - header.getBoundingClientRect().top
    if (marker !== cell) {
      if (marker) delete marker.dataset.columnDrop
      marker = cell
    }
    marker.dataset.columnDrop = next ? 'before' : 'after'
    table.style.setProperty('--column-drop-height', height + 'px')
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(update)
  }

  function move(e) {
    clientX = pointerX(e)
    schedule()
  }

  function cancel() {
    cancelAnimationFrame(frame)
    document.removeEventListener('pointermove', move, true)
    document.removeEventListener('touchmove', move, true)
    viewport.removeEventListener('scroll', schedule)
    delete marker.dataset.columnDrop
    document.body.classList.remove('is-reordering-columns')
    delete table.dataset.reorderingColumns
    table.style.removeProperty('--column-drop-height')
  }

  function finish(e) {
    cancel()
    if (!header.isConnected || e.type.endsWith('cancel')) return
    const slot = getSlot(pointerX(e) ?? clientX)
    // Removing a column shifts all later slots one position to the left.
    const to = slot > from ? slot - 1 : slot
    if (to === from) return
    const order = columns.map((col) => col.prop)
    const [movedProp] = order.splice(from, 1)
    order.splice(to, 0, movedProp)
    return { order, movedProp }
  }

  // Avoid a body-wide :has() selector invalidating unrelated rows on menu changes.
  document.body.classList.add('is-reordering-columns')
  table.dataset.reorderingColumns = ''
  document.addEventListener('pointermove', move, true)
  document.addEventListener('touchmove', move, { capture: true, passive: true })
  viewport.addEventListener('scroll', schedule, { passive: true })
  update()
  return { cancel, finish }
}
