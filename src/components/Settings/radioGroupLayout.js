// Measure the natural one-line options, not their stretched stacked widths, so
// a group can return to a horizontal layout when space becomes available again.
export function observeRadioGroupLayout(group) {
  let frame = 0
  let active = true
  let previousWidth = -1

  const measure = () => {
    frame = 0
    if (!active || !group.isConnected || !group.getClientRects().length) return
    const style = getComputedStyle(group)
    const available =
      group.clientWidth -
      (parseFloat(style.paddingLeft) || 0) -
      (parseFloat(style.paddingRight) || 0)
    if (available <= 0) return

    group.setAttribute('data-radio-layout', 'measuring')
    const options = Array.from(group.querySelectorAll(':scope > .el-radio'))
    const gap = parseFloat(style.columnGap) || 0
    const required =
      options.reduce((width, option) => width + option.getBoundingClientRect().width, 0) +
      Math.max(0, options.length - 1) * gap
    // Probe and restore within the same frame, without remounting any controls.
    if (required > available + 0.5) group.setAttribute('data-radio-layout', 'stacked')
    else group.removeAttribute('data-radio-layout')
  }
  const schedule = () => {
    if (active && !frame) frame = requestAnimationFrame(measure)
  }
  const resizeObserver = new ResizeObserver(([entry]) => {
    // Stacking changes height; only width changes require another measurement.
    if (entry.contentRect.width === previousWidth) return
    previousWidth = entry.contentRect.width
    schedule()
  })
  const mutationObserver = new MutationObserver(schedule)
  resizeObserver.observe(group)
  mutationObserver.observe(group, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['class', 'style', 'hidden']
  })
  document.fonts?.ready.then(schedule)
  document.fonts?.addEventListener('loadingdone', schedule)
  schedule()

  return () => {
    active = false
    cancelAnimationFrame(frame)
    resizeObserver.disconnect()
    mutationObserver.disconnect()
    document.fonts?.removeEventListener('loadingdone', schedule)
    group.removeAttribute('data-radio-layout')
  }
}
