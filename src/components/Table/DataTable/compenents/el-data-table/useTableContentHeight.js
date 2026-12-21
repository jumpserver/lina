import { onBeforeUnmount, onMounted, onUpdated, ref } from 'vue'

export function useTableContentHeight(isEnabled) {
  const tableSurface = ref(null)
  const contentHeights = ref({ header: 0, body: 0, pagination: 0 })
  const paginationWidth = ref(0)
  const paginationTotalWidth = ref(0)
  let observer
  let resizeFrame
  let observedElements = []

  function measure() {
    const [header, body, pagination] = observedElements.map((element) =>
      Math.ceil(element?.getBoundingClientRect().height || 0)
    )
    // Keep the last measurement while a cached tab is hidden.
    if (!header && !body && !pagination) return
    paginationWidth.value = observedElements[2]?.clientWidth || 0
    paginationTotalWidth.value = observedElements[3]?.offsetWidth || 0
    const previous = contentHeights.value
    if (
      header !== previous.header ||
      body !== previous.body ||
      pagination !== previous.pagination
    ) {
      contentHeights.value = { header, body, pagination }
    }
  }

  function refresh() {
    const surface = isEnabled() ? tableSurface.value : null
    // Observe intrinsic content, never the constrained viewport: measuring the
    // viewport would preserve clipped rows and feed layout changes back into itself.
    const elements = [
      surface?.querySelector('.el-table__header, .el-table__body-header'),
      surface?.querySelector('.el-table__body > tbody'),
      surface?.querySelector('.el-data-table__pagination-viewport'),
      surface?.querySelector('.el-data-table__pagination-viewport .el-pagination__total')
    ]
    if (elements.some((element, index) => element !== observedElements[index])) {
      observer?.disconnect()
      observedElements = elements
      if (surface && typeof ResizeObserver !== 'undefined') {
        // Resizing the surface during observer delivery would resize the
        // Element Plus scrollbar in the same cycle. Vue updates measure below.
        observer ||= new ResizeObserver(() => {
          cancelAnimationFrame(resizeFrame)
          resizeFrame = requestAnimationFrame(measure)
        })
        elements.forEach((element) => element && observer.observe(element))
      }
    }
    if (surface) measure()
  }

  onMounted(refresh)
  // Rebind after Element Plus replaces its table when columns/mode change.
  onUpdated(refresh)
  onBeforeUnmount(() => {
    observer?.disconnect()
    cancelAnimationFrame(resizeFrame)
  })

  return { tableSurface, contentHeights, paginationWidth, paginationTotalWidth }
}
