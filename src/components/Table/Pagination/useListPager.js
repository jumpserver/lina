import { ref, watch } from 'vue'

// Standalone lists do not have the data table's content-size observer.
export function useListPager() {
  const paginationViewport = ref(null)
  const width = ref(0)
  const totalWidth = ref(0)
  watch(paginationViewport, (element, _, onCleanup) => {
    if (!element) return
    const total = element.querySelector('.el-pagination__total')
    function measure() {
      width.value = element.clientWidth
      totalWidth.value = total?.offsetWidth || 0
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    let frame
    const observer = new ResizeObserver(() => {
      // Mounting a size selector during observer delivery can trigger another layout.
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    })
    observer.observe(element)
    if (total) observer.observe(total)
    onCleanup(() => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    })
  })
  const pagerAttrs = (current, size, total) =>
    fitPager(width.value, current, Math.ceil(total / size), totalWidth.value)
  return { paginationViewport, pagerAttrs }
}

// The list footer uses 24px buttons with 2px gaps. Wider numbers also need
// room for their digits (12px font), horizontal padding and border.
const button = 26
const numberWidth = (page) => Math.max(button, String(page).length * 7 + 8)

export function fitPager(width, current, pages, totalWidth = 0) {
  if (!width) return {}

  // Element Plus defaults to seven numbers. At either end leave room
  // for the jump button within those seven slots: 1 2 3 4 5 … last.
  const atStart = pages > 7 && current <= 4
  const atEnd = pages > 7 && current >= pages - 3
  const trim = atStart ? 'trim-page-end' : atEnd ? 'trim-page-start' : undefined
  if (width > 767) return trim ? { class: trim } : {}

  // Reserve padding, the size selector, a small gap and both arrows.
  // Budget for the widest three adjacent numbers so paging across a digit
  // boundary doesn't move the controls onto a second line.
  const fullRow = width - 16 - 92 - 4 - 2 * button
  const inline = fullRow - totalWidth - 8
  const pageCount = Math.max(1, pages)
  const stacked = inline < Math.min(3, pageCount) * numberWidth(pageCount)
  const range = fitRange(stacked ? fullRow : inline, current, pageCount, trim)
  return stacked ? { ...range, class: ['is-stacked', range.class] } : range
}

function fitRange(available, current, pages, trim) {
  if (pages <= 1) return { pagerCount: 5 }
  const ends = button + numberWidth(pages)

  // In the middle, reserve two of the seven slots for jump buttons.
  const maxCount = pages <= 7 || trim ? 7 : 5
  for (let count = maxCount; count >= 5; count -= 2) {
    const half = (count - 1) / 2
    const prev = pages > count && current > half + 1
    const next = pages > count && current < pages - half
    const length = Math.min(count, pages) - 2
    const start = !prev ? 2 : next ? current - half + 1 : pages - length
    let used = ends + (Number(prev) + Number(next)) * button
    for (let i = 0; i < length; i++) used += numberWidth(start + i)
    if (used <= available) return { pagerCount: count, class: count === 7 ? trim : undefined }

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
  if (current === 1 && available >= 3 * button) {
    return { pagerCount: 5, class: 'first-three' }
  }
  if (current === pages && available >= 3 * numberWidth(pages)) {
    return { pagerCount: 5, class: 'last-three' }
  }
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
