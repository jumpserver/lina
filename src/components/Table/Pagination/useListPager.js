import { ref, watch } from 'vue'

// Standalone lists do not have the data table's content-size observer.
export function useListPager() {
  const paginationViewport = ref(null)
  const width = ref(0)
  watch(paginationViewport, (element, _, onCleanup) => {
    if (!element) return
    width.value = element.clientWidth
    if (typeof ResizeObserver === 'undefined') return
    let frame
    const observer = new ResizeObserver(([entry]) => {
      // Mounting a size selector during observer delivery can trigger another layout.
      cancelAnimationFrame(frame)
      const nextWidth = entry.contentRect.width
      if (width.value !== nextWidth) {
        frame = requestAnimationFrame(() => {
          width.value = nextWidth
        })
      }
    })
    observer.observe(element)
    onCleanup(() => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    })
  })
  const pagerAttrs = (current, size, total) =>
    fitPager(width.value, current, Math.ceil(total / size))
  return { paginationViewport, pagerAttrs }
}

// The list footer uses 24px buttons with 2px gaps. Wider numbers also need
// room for their digits (12px font), horizontal padding and border.
const button = 26
const numberWidth = (page) => Math.max(button, String(page).length * 7 + 8)

export function fitPager(width, current, pages) {
  if (!width || width > 767) return {}

  // Reserve the side padding, size selector, a small gap and both arrows.
  const available = width - 16 - 92 - 4 - 2 * button
  const ends = button + numberWidth(pages)

  // Element Plus accepts odd counts from 5 to 21. Only charge for jump
  // buttons that appear at this position and the numbers between the ends.
  const maxCount = Math.max(5, Math.min(21, pages + (pages % 2 === 0 ? 1 : 0)))
  for (let count = maxCount; count >= 5; count -= 2) {
    const half = (count - 1) / 2
    const prev = pages > count && current > half + 1
    const next = pages > count && current < pages - half
    const length = Math.min(count, pages) - 2
    const start = !prev ? 2 : next ? current - half + 1 : pages - length
    let used = ends + (Number(prev) + Number(next)) * button
    for (let i = 0; i < length; i++) used += numberWidth(start + i)
    if (used <= available) return { pagerCount: count }

    // An even number fits. Trim the page next to an ellipsis, keeping
    // the current page and a contiguous range around it.
    if (next && used - numberWidth(start + length - 1) <= available) {
      return { pagerCount: count, class: 'trim-page-end' }
    }
    if (prev && used - numberWidth(start) <= available) {
      return { pagerCount: count, class: 'trim-page-start' }
    }
  }

  // Below five numbers, keep one page between the endpoints. On the
  // first and last pages use the adjacent page instead of leaving a gap.
  const jumps = Number(current > 3) + Number(current < pages - 2)
  const middle = Math.min(Math.max(2, current), pages - 1)
  if (
    pages > 5 &&
    current !== 3 &&
    current !== pages - 2 &&
    ends + jumps * button + numberWidth(middle) <= available
  ) {
    return { pagerCount: 5, class: 'compact-page-range' }
  }

  // On very narrow lists show consecutive numbers around the current page.
  const left = current > 1 ? numberWidth(current - 1) : 0
  const right = current < pages ? numberWidth(current + 1) : 0
  const room = available - numberWidth(current)
  return {
    pagerCount: 5,
    class: {
      'nearby-pages': true,
      'hide-previous': left > room,
      'hide-next': left + right > room
    }
  }
}
