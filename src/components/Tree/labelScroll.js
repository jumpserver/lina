import { onBeforeUnmount, onDeactivated } from 'vue'

// Delegate to the tree so virtual rows and zTree's generated nodes need no listeners.
export function useTreeLabelScroll(rowSelector, labelSelector, { tapTarget, selectedRow }) {
  let timer
  let animation

  function reset() {
    clearTimeout(timer)
    timer = null
    animation?.cancel()
    animation = null
  }

  function reveal(row, activeSelector) {
    timer = null
    const label = row.querySelector(labelSelector)
    if (!label?.clientWidth || !row.matches(activeSelector)) return
    const overflow = label.scrollWidth - label.clientWidth
    if (overflow <= 0) return

    // Slow down over the last character. A quadratic ease-out starts at twice
    // its average speed, so give that distance twice the time for a smooth join.
    const tail = Math.min(16, overflow / 4)
    const travel = overflow - tail
    const duration = Math.max(800, (overflow + tail) * 28)
    // Slide a slightly wider mask to keep the first and last characters clear.
    const edge = Math.min(8, overflow, label.clientWidth / 4)
    const style = {
      textOverflow: 'clip',
      maskImage: `linear-gradient(90deg, transparent, black ${edge}px, black calc(100% - ${edge}px), transparent)`,
      maskSize: `calc(100% + ${edge}px) 100%`
    }

    // Keep the icon, count and actions still. Real scrolling would also trigger pagination.
    animation = label.animate(
      [
        { ...style, textIndent: '0px', maskPosition: '100% 0' },
        {
          offset: travel / (overflow + tail),
          textIndent: `-${travel}px`,
          easing: 'cubic-bezier(0.333, 0.667, 0.667, 1)'
        },
        { ...style, textIndent: `-${overflow}px`, maskPosition: '0% 0' }
      ],
      { duration, fill: 'forwards' }
    )
  }

  function schedule(row, activeSelector = ':hover') {
    // A click or moving onto the count must preserve both the hover delay and scroll progress.
    if (timer || animation) return
    if (!row || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    timer = setTimeout(() => reveal(row, activeSelector), 550)
  }

  onBeforeUnmount(reset)
  onDeactivated(reset)
  return {
    onPointerover({ target, pointerType, buttons }) {
      if (pointerType !== 'mouse' || buttons) return
      schedule(target.closest(rowSelector))
    },
    onPointerout({ target, relatedTarget, pointerType }) {
      // Lifting a finger fires pointerout before the tap selects the row.
      if (pointerType !== 'mouse') return
      if (target.closest(rowSelector) !== relatedTarget?.closest?.(rowSelector)) reset()
    },
    onDragstartCapture: reset,
    onPointerupCapture({ target, pointerType, button }) {
      if (button !== 0) return
      const row = target.closest(rowSelector)
      if (pointerType === 'mouse') {
        if (!target.closest('button, input')) schedule(row)
      } else if (target.closest(tapTarget)) {
        // Measure after selection, when the row actions have taken their space.
        reset()
        schedule(row, selectedRow)
      }
    },
    onScrollCapture: reset
  }
}
