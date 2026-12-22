export function isColumnDraggable(column) {
  return (
    !!column.prop &&
    column.draggable !== false &&
    !column.fixed &&
    !column.pinOriginalFixed &&
    column.prop !== 'actions' &&
    !['selection', 'index', 'expand'].includes(column.type)
  )
}

// The visible order can also change by dragging a table header. Refill only
// those slots so hiding a column and showing it later preserves its position.
export function getPreferenceColumns(columns, visibleProps, savedOrder) {
  const byProp = new Map(columns.filter((col) => col.prop).map((col) => [col.prop, col]))
  const visible = new Set(visibleProps.filter((prop) => byProp.has(prop)))
  const previous = Array.isArray(savedOrder) && savedOrder.length ? savedOrder : visible
  const slots = new Set([...previous, ...byProp.keys()])
  const sequence = visible.values()
  return Array.from(slots, (prop) =>
    byProp.get(visible.has(prop) ? sequence.next().value : prop)
  ).filter(Boolean)
}

export function reorderColumnsByHeader(columns, headerProps, movedProp) {
  const movedColumn = columns.find((column) => column.prop === movedProp)
  if (!movedColumn || !isColumnDraggable(movedColumn)) {
    return columns
  }

  // Fixed and utility columns retain their slots even when Element Plus groups
  // them differently in the rendered header.
  const movableColumns = columns.filter(isColumnDraggable)
  const movableByProp = new Map(movableColumns.map((column) => [column.prop, column]))
  const orderedProps = headerProps.filter((prop) => movableByProp.has(prop))
  if (
    orderedProps.length !== movableColumns.length ||
    new Set(orderedProps).size !== movableColumns.length
  ) {
    return columns
  }

  let index = 0
  const reordered = columns.map((column) =>
    movableByProp.has(column.prop) ? movableByProp.get(orderedProps[index++]) : column
  )
  return reordered.every((column, position) => column === columns[position]) ? columns : reordered
}
