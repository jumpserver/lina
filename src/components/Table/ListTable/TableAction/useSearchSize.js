import { reactive } from 'vue'

// Keep the grip's touch target clear of the next control.
const resizeGap = 8

function availableWidth(toolbar, search, input, left) {
  // In compact mode the editor already fills the entire available row.
  if (toolbar.classList.contains('is-compact')) return 0
  const field = input.getBoundingClientRect()
  const row = toolbar.getBoundingClientRect()
  let edge = left ? row.left + resizeGap : row.right - resizeGap
  if (!left && search.classList.contains('left')) {
    // The flexible spacer follows the date picker. Both controls can move
    // into that space without displacing the tools at the end of the row.
    const spacer = Number.parseFloat(getComputedStyle(search, '::before').width)
    if (Number.isFinite(spacer)) return Math.floor(field.width + spacer)
    // On stacked toolbars the input's auto margin takes the spacer's place.
    const margin = Number.parseFloat(getComputedStyle(input).marginRight) || 0
    if (toolbar.classList.contains('has-search-row')) {
      const gap = Number.parseFloat(getComputedStyle(search).columnGap) || 0
      return Math.floor(field.width + margin - Math.max(0, resizeGap - gap))
    }
    edge = Math.min(edge, search.getBoundingClientRect().right - margin)
  }
  const siblings = [...toolbar.children, ...search.children]
  return widthToNearestControl(siblings, search, input, field, left, edge)
}

function widthToNearestControl(siblings, search, input, field, left, edge) {
  for (const sibling of siblings) {
    if (sibling === input || sibling === search) continue
    const box = sibling.getBoundingClientRect()
    if (!box.width || box.bottom <= field.top || box.top >= field.bottom) continue
    if (left && box.right <= field.right) edge = Math.max(edge, box.right + resizeGap)
    if (!left && box.left >= field.left) edge = Math.min(edge, box.left - resizeGap)
  }
  return Math.floor(left ? field.right - edge : edge - field.left)
}

export function useSearchSize() {
  let drag
  let preferred = 0
  const size = reactive({
    min: 0,
    max: 0,
    left: false,
    stacked: false,
    width: 0,
    get style() {
      if (size.width <= size.min) return null
      // Keep the intrinsic width for toolbar wrapping. Only the flex item
      // grows, so shrinking the viewport gives the space back to the tools.
      const width = size.width + 'px'
      // Use the initial basis for line breaks before distributing free space.
      if (size.stacked) return { flexGrow: 1, maxWidth: width }
      if (!size.left) return { flexBasis: width, maxWidth: width }
      return {
        '--table-search-width': width,
        marginLeft: size.min - size.width + 'px'
      }
    },
    measure(toolbar, search, input, style) {
      size.min = Number.parseFloat(style.getPropertyValue('--table-search-width'))
      size.stacked = toolbar.classList.contains('has-search-row')
      size.left =
        search.classList.contains('right') &&
        !size.stacked &&
        !toolbar.matches('.pinned-search, .is-compact')
      const limit = availableWidth(toolbar, search, input, size.left)
      size.max = Math.max(size.min, limit)
      size.width = Math.min(size.max, Math.max(size.min, preferred))
      if (size.min === size.max) size.stop()
    },
    start(event) {
      if (event.button !== 0 || !event.isPrimary) return
      event.preventDefault()
      event.currentTarget.setPointerCapture(event.pointerId)
      drag = { id: event.pointerId, x: event.clientX, width: size.width }
    },
    move(event) {
      if (drag?.id !== event.pointerId) return
      resize(drag.width + (event.clientX - drag.x) * (size.left ? -1 : 1))
    },
    stop() {
      drag = undefined
    },
    toggleWidth() {
      resize(size.width < size.max ? size.max : size.min)
    },
    nudge(event) {
      const step = size.left ? -16 : 16
      const next = {
        ArrowLeft: size.width - step,
        ArrowRight: size.width + step,
        Home: size.min,
        End: size.max
      }
      if (!Object.hasOwn(next, event.key)) return
      event.preventDefault()
      event.stopPropagation()
      resize(next[event.key])
    }
  })
  function resize(width) {
    preferred = Math.min(size.max, Math.max(size.min, Math.round(width)))
    size.width = preferred
  }
  return size
}
