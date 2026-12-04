const paddingProperty = '--settings-card-extra-space'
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
      item.padding = target - bottoms[i]
      cursor.index++
      cursor.top = target + gap
    }
  }
}

// Offset each block by the heights and gaps in its own column. Using grid
// rows for this would also count empty space left by taller neighboring rows.
function positionColumns(columns, gap) {
  const tracks = Array.from(columns, ([column, items]) => ({
    column,
    items: items.sort((a, b) => a.row - b.row),
    height: items.reduce((total, item) => total + item.height, gap * (items.length - 1))
  }))
  const groups = groupColumns(tracks.sort((a, b) => a.height - b.height))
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
        item.padding = extra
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
  const blocks = new Map()
  const contentHeights = new WeakMap()
  let frame = 0

  function clear(block, card) {
    setLength(block, offsetProperty)
    setLength(card, paddingProperty)
  }

  function measure() {
    frame = 0
    const columns = new Map()
    const items = new Map()
    const gridStyle = getComputedStyle(grid)
    for (const [block, card] of blocks) {
      const area = getComputedStyle(block).getPropertyValue('--settings-active-area')
      const [row, column] = area.split('/').map(Number)
      const blockRect = block.getBoundingClientRect()
      if (!column || !blockRect.height) continue
      const contentHeight = contentHeights.get(card)
      if (contentHeight === undefined) return // ResizeObserver delivers the initial natural size.
      const style = getComputedStyle(card)
      // The observed content box excludes our added padding. Include the
      // border and any separate section slot rendered in front of this card.
      const border = parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth)
      const slotHeight = blockRect.height - card.getBoundingClientRect().height
      const item = { row, height: contentHeight + border + slotHeight }
      items.set(block, item)
      if (!columns.has(column)) columns.set(column, [])
      columns.get(column).push(item)
    }

    const stacked = columns.size > 1 && grid.classList.contains('settings-form-grid--cards')
    if (stacked) positionColumns(columns, parseFloat(gridStyle.rowGap))
    grid.toggleAttribute('data-card-stacks', stacked)
    for (const [block, card] of blocks) {
      const item = stacked && items.get(block)
      setLength(block, offsetProperty, item?.offset)
      setLength(card, paddingProperty, item?.padding)
    }
  }

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(measure)
  }
  const observer = new ResizeObserver((entries) => {
    for (const entry of entries) contentHeights.set(entry.target, entry.contentRect.height)
    schedule()
  })
  observer.observe(grid)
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
      observer.unobserve(block)
      observer.unobserve(card)
      blocks.delete(block)
      clear(block, card)
    }
    for (const [block, card] of current) {
      if (blocks.has(block)) continue
      blocks.set(block, card)
      observer.observe(card)
      observer.observe(block)
    }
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
