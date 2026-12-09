const minHeightProperty = '--settings-card-min-height'
const offsetProperty = '--settings-card-offset'
export const columnTolerance = 100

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
      item.extraHeight = target - bottoms[i]
      cursor.index++
      cursor.top = target + gap
    }
  }
}

function alignColumns(columns, gap, equalizeTwoColumns) {
  const tracks = Array.from(columns, ([column, items]) => ({
    column,
    items,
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
      for (const item of items) item.extraHeight = extra
    }
  }
}

function setLength(element, property, size = 0) {
  const value = size ? size + 'px' : ''
  if (element.style.getPropertyValue(property) !== value) {
    element.style.setProperty(property, value)
  }
}

// On a responsive reflow, measure the collapsed content even if a preview
// or help text is open. The card itself may still have the previous minimum.
function measureBaseline(item) {
  const { card, cardHeight, blockHeight } = item
  const style = getComputedStyle(card)
  const border = parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth)
  item.contentHeight = Array.from(card.children).reduce(
    (height, section) => height + section.getBoundingClientRect().height,
    border
  )
  let collapsedHeight = item.contentHeight
  for (const detail of card.querySelectorAll(
    '.settings-field-help__details, .settings-disclosure__content'
  )) {
    if (detail.parentElement.closest('.settings-disclosure__content')) continue
    const rect = detail.getBoundingClientRect()
    if (!rect.height) continue
    // The disclosure gap is outside the content box. Help uses inner padding.
    collapsedHeight -= detail.classList.contains('settings-disclosure__content')
      ? rect.bottom - detail.previousElementSibling.getBoundingClientRect().bottom
      : rect.height
  }
  item.slotHeight = blockHeight - cardHeight
  item.height = collapsedHeight + item.slotHeight
}

export function observeCardColumnLayout(grid) {
  let blocks = new Map()
  let previousItems = new Map()
  let previousOptions
  let frame = 0

  function clear(block, card) {
    setLength(block, offsetProperty)
    setLength(card, minHeightProperty)
  }

  function measure() {
    frame = 0
    const gridStyle = getComputedStyle(grid)
    const rowSize = gridStyle.getPropertyValue('--settings-wide-rows').trim()
      ? gridStyle.gridTemplateColumns.split(' ').length
      : 0
    const gap = parseFloat(gridStyle.rowGap)
    const equalize = grid.classList.contains('settings-form-grid--equalize-two')
    const tracks = new Map()
    const items = new Map()
    let changed = false
    for (const [block, card] of blocks) {
      const area = getComputedStyle(block).getPropertyValue('--settings-active-area')
      const [row, column] = area.split('/').map(Number)
      if (!rowSize && !column) continue
      const { width, height: cardHeight } = card.getBoundingClientRect()
      if (!cardHeight) continue
      const track = rowSize ? Math.floor(items.size / rowSize) : column
      const previous = previousItems.get(block)
      if (
        previous?.card !== card ||
        previous.width !== width ||
        previous.area !== area ||
        previous.track !== track
      ) {
        changed = true
      }
      const item = {
        card,
        width,
        area,
        track,
        row,
        cardHeight,
        blockHeight: block.getBoundingClientRect().height
      }
      items.set(block, item)
      if (!tracks.has(track)) tracks.set(track, [])
      tracks.get(track).push(item)
    }

    const stacked =
      !rowSize && tracks.size > 1 && grid.classList.contains('settings-form-grid--cards')
    const options = [rowSize, gap, equalize, stacked].join('/')
    if (stacked) {
      for (const column of tracks.values()) column.sort((a, b) => a.row - b.row)
    }

    // Align once per layout. A change in content height must never redistribute
    // the spare space that was assigned to other cards.
    if (changed || items.size !== previousItems.size || previousOptions !== options) {
      for (const item of items.values()) measureBaseline(item)
      if (stacked) alignColumns(tracks, gap, equalize)
      if (rowSize) {
        for (const row of tracks.values()) {
          const height = Math.max(...row.map((item) => item.height))
          for (const item of row) item.extraHeight = height - item.height
        }
      }
      grid.toggleAttribute('data-card-stacks', stacked)
      for (const [block, card] of blocks) {
        const item = items.get(block)
        const minimum = item?.extraHeight > 0 ? item.height - item.slotHeight + item.extraHeight : 0
        setLength(card, minHeightProperty, minimum)
        if (item) item.blockHeight = Math.max(item.contentHeight, minimum) + item.slotHeight
      }
      previousOptions = options
      previousItems = items
    }

    // Only move cards that follow a resized block in its own column.
    if (stacked) {
      for (const column of tracks.values()) {
        let offset = 0
        for (const item of column) {
          item.offset = offset
          offset += item.blockHeight + gap
        }
      }
    }
    for (const block of blocks.keys()) setLength(block, offsetProperty, items.get(block)?.offset)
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
    for (const block of blocks.keys()) if (!current.has(block)) observer.unobserve(block)
    for (const block of current.keys()) if (!blocks.has(block)) observer.observe(block)
    blocks = current
    schedule()
  }
  observer.observe(grid)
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
