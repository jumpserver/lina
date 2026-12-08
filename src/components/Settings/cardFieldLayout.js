const inlineRow = '.el-form-item:not(.settings-row--wide):not(.settings-row--radio)'
// Disclosures below the field are intentionally full-width, even in an inline row.
const valueControl = ':scope > :not(.help-block, .el-form-item__error, .settings-disclosure)'

// Keep a card's fields in one layout, using the actual translated labels and
// control widths rather than a viewport breakpoint or a particular input type.
export function observeCardFieldLayout(card) {
  let frame = 0
  let active = true
  let previousWidth = -1

  const measure = () => {
    frame = 0
    if (!active || !card.isConnected || !card.getBoundingClientRect().width) return

    // Probe the natural inline layout and apply the result before the browser
    // paints. Measuring the stacked layout would prevent recovery on widening.
    card.removeAttribute('data-field-layout')
    const stacked = Array.from(card.querySelectorAll(inlineRow)).some((row) => {
      if (row.closest('.settings-card') !== card) return false
      const label = row.querySelector(':scope > .el-form-item__label')
      const content = row.querySelector(':scope > .el-form-item__content')
      if (!label || !content || !label.getClientRects().length) return false
      const labelRect = label.getBoundingClientRect()
      if (!labelRect.height) return false
      return Array.from(content.querySelectorAll(valueControl)).some((control) => {
        const rect = control.getBoundingClientRect()
        return rect.width > 0 && rect.height > 0 && rect.top >= labelRect.bottom - 0.5
      })
    })
    if (stacked) card.setAttribute('data-field-layout', 'stacked')
  }

  const schedule = () => {
    if (active && !frame) frame = requestAnimationFrame(measure)
  }
  const resizeObserver = new ResizeObserver(([entry]) => {
    // Stacking changes height, not the available width. Ignore those callbacks
    // so applying the layout cannot start a resize/measurement loop.
    if (entry.contentRect.width === previousWidth) return
    previousWidth = entry.contentRect.width
    schedule()
  })
  const mutationObserver = new MutationObserver(schedule)
  resizeObserver.observe(card)
  mutationObserver.observe(card, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    // Includes conditional fields and control sizes, excluding our own result.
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
  }
}
