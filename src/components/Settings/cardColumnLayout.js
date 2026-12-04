const minHeightProperty = '--settings-card-min-height'
const offsetProperty = '--settings-card-offset'
const columnTolerance = 80

// After sorting by height, try each valid group starting at a given column.
// Prefer pairing every column, then fewer groups, then the closest heights.
function groupColumns(columns) {
  const best = Array(columns.length + 1)
  best[columns.length] = { groups: [], singles: 0, spread: 0 }
  for (let start = columns.length - 1; start >= 0; start--) {
    const options = []
    for (let end = start; end < columns.length; end++) {
      const spread = columns[end].height - columns[start].height
      if (spread > columnTolerance) break
      const rest = best[end + 1]
      options.push({
        groups: [columns.slice(start, end + 1), ...rest.groups],
        singles: rest.singles + (start === end ? 1 : 0),
        spread: rest.spread + spread
      })
    }
    best[start] = options.sort(
      (a, b) =>
        a.singles - b.singles ||
        a.groups.length - b.groups.length ||
        a.spread - b.spread ||
        b.groups[0].length - a.groups[0].length
    )[0]
  }
  return best[0].groups
}

// Walk down the visible columns together. A tall card can meet the second
// card next door, so compare their bottom edges instead of their row indices.
function alignOverlappingCards(tracks, gap) {
  const cursors = tracks.map(({ column, items }) => ({ column, items, index: 0, top: 0 }))
  while (true) {
    const bottoms = cursors.map(({ items, index, top }) =>
      index < items.length ? top + items[index].height : Infinity
    )
    const firstBottom = Math.min(...bottoms)
    if (firstBottom === Infinity) return

    const overlaps = (index) =>
      cursors[index].top < firstBottom && bottoms[index] - firstBottom <= columnTolerance
    let left = bottoms.indexOf(firstBottom)
    let right = left
    while (
      left > 0 &&
      cursors[left - 1].column === cursors[left].column - 1 &&
      overlaps(left - 1)
    ) {
      left--
    }
    while (
      right + 1 < cursors.length &&
      cursors[right + 1].column === cursors[right].column + 1 &&
      overlaps(right + 1)
    ) {
      right++
    }
    const target = Math.max(...bottoms.slice(left, right + 1))
    for (let i = left; i <= right; i++) {
      const cursor = cursors[i]
      const item = cursor.items[cursor.index]
      item.offset = cursor.top
      item.extraHeight = target - bottoms[i]
      cursor.index++
      cursor.top = target + gap
    }
  }
}

// Offset each block by the heights and gaps in its own column. Using grid
// rows for this would also count empty space left by taller neighboring rows.
function positionColumns(columns, gap, equalizeTwoColumns) {
  const tracks = Array.from(columns, ([column, items]) => ({
    column,
    items: items.sort((a, b) => a.row - b.row),
    height: items.reduce((total, item) => total + item.height, gap * (items.length - 1))
  }))
  tracks.sort((a, b) => a.height - b.height)
  const groups = equalizeTwoColumns && tracks.length === 2 ? [tracks] : groupColumns(tracks)
  if (groups.length === tracks.length && tracks.some(({ items }) => items.length > 1)) {
    alignOverlappingCards(
      tracks.sort((a, b) => a.column - b.column),
      gap
    )
    return
  }
  for (const group of groups) {
    const target = group.at(-1).height
    for (const { items, height } of group) {
      const extra = (target - height) / items.length
      let offset = 0
      for (const item of items) {
        item.offset = offset
        item.extraHeight = extra
        offset += item.height + gap + extra
      }
    }
  }
}

function setLength(element, property, size = 0) {
  const value = size ? size + 'px' : ''
  if (element.style.getPropertyValue(property) !== value) {
    element.style.setProperty(property, value)
  }
}

export function observeCardColumnLayout(grid) {
  let blocks = new Map()
  let observed = new Set()
  let frame = 0

  function clear(block, card) {
    setLength(block, offsetProperty)
    setLength(card, minHeightProperty)
  }

  function measure() {
    frame = 0
    const columns = new Map()
    const items = new Map()
    const gridStyle = getComputedStyle(grid)
    const rowSize = gridStyle.getPropertyValue('--settings-wide-rows').trim()
      ? gridStyle.gridTemplateColumns.split(' ').length
      : 0
    const rows = new Map()
    for (const [block, card] of blocks) {
      const area = getComputedStyle(block).getPropertyValue('--settings-active-area')
      const [row, column] = area.split('/').map(Number)
      if (!rowSize && !column) continue
      const cardRect = card.getBoundingClientRect()
      if (!cardRect.height) continue
      const style = getComputedStyle(card)
      const border = parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth)
      // Header, body and footer keep their intrinsic sizes even when the card
      // has an aligned minimum height. Expanded help includes its own spacing.
      const contentHeight = Array.from(card.children).reduce(
        (height, section) => height + section.getBoundingClientRect().height,
        border
      )
      const expandedHelpHeight = Array.from(
        card.getElementsByClassName('settings-field-help__details')
      ).reduce((height, detail) => height + detail.getBoundingClientRect().height, 0)
      const collapsedCardHeight = contentHeight - expandedHelpHeight
      const slotHeight = block.getBoundingClientRect().height - cardRect.height
      const item = {
        row,
        collapsedCardHeight,
        height: collapsedCardHeight + slotHeight,
        expandedHelpHeight
      }
      const tracks = rowSize ? rows : columns
      const track = rowSize ? Math.floor(items.size / rowSize) : column
      items.set(block, item)
      if (!tracks.has(track)) tracks.set(track, [])
      tracks.get(track).push(item)
    }

    const stacked = columns.size > 1 && grid.classList.contains('settings-form-grid--cards')
    if (stacked) {
      positionColumns(
        columns,
        parseFloat(gridStyle.rowGap),
        grid.classList.contains('settings-form-grid--equalize-two')
      )
      for (const column of columns.values()) {
        let overflow = 0
        for (const item of column) {
          item.offset += overflow
          overflow += Math.max(0, item.expandedHelpHeight - item.extraHeight)
        }
      }
    }
    for (const row of rows.values()) {
      const height = Math.max(...row.map((item) => item.height))
      for (const item of row) item.extraHeight = height - item.height
    }
    grid.toggleAttribute('data-card-stacks', stacked)
    for (const [block, card] of blocks) {
      const item = items.get(block)
      setLength(block, offsetProperty, item?.offset)
      setLength(
        card,
        minHeightProperty,
        item?.extraHeight > 0 ? item.collapsedCardHeight + item.extraHeight : 0
      )
    }
  }

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(measure)
  }
  const observer = new ResizeObserver(schedule)
  const refresh = () => {
    const current = new Map(
      [
        ...grid.querySelectorAll(
          ':scope > .settings-block > .settings-card:not(.settings-form-card)'
        )
      ].map((card) => [card.parentElement, card])
    )
    for (const [block, card] of blocks) {
      if (current.get(block) === card) continue
      clear(block, card)
    }
    blocks = current
    // A section can grow inside the existing minimum without resizing the card.
    const next = new Set([grid])
    for (const [block, card] of blocks) {
      next.add(block)
      for (const section of card.children) next.add(section)
    }
    for (const target of observed) if (!next.has(target)) observer.unobserve(target)
    for (const target of next) if (!observed.has(target)) observer.observe(target)
    observed = next
    schedule()
  }
  refresh()
  return {
    refresh,
    stop() {
      observer.disconnect()
      cancelAnimationFrame(frame)
      grid.removeAttribute('data-card-stacks')
      for (const [block, card] of blocks) clear(block, card)
    }
  }
}
