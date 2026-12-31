import { autoUpdate, computePosition, flip, hide, offset, shift } from '@floating-ui/dom'
import { TABLE_ACTION_TOOLTIP_SHOW_DELAY, TOOLTIP_SHOW_DELAY } from '../utils/const.js'

const popupSelector =
  '.el-popper, .el-dialog, .el-drawer, .el-message-box, [role="dialog"], .x-tree-context-menu'
const panelSelector = `[data-tooltip-boundary], ${popupSelector}`
const inset = 6
const gap = 4
const closeDelay = 150
const tooltipId = 'jms-button-tooltip'

// Only trim the end of explanatory copy. Keep separators and punctuation between sentences.
export function tooltipText(text) {
  if (typeof text !== 'string') return text
  return (
    text
      .trimEnd()
      .replace(/[。．.!！?？…，,、:：;；]+$/u, '')
      .trimEnd() || text
  )
}

// Lazy hints can measure the active trigger without inspecting every row.
function resolveContent({ content, verbatim }, trigger) {
  const text = typeof content === 'function' ? content(trigger) : content
  return verbatim ? text : tooltipText(text)
}

function renderContent(container, content, { shortcut, heading }) {
  const details = Array.isArray(content)
  container.classList.toggle('button-tooltip__details', details)
  if (details) return renderDetails(container, content, heading)
  if (container.firstChild?.nodeValue !== content) container.textContent = content

  const key = container.querySelector('kbd')
  if (!shortcut) return key?.remove()
  if (key?.textContent === shortcut) return
  const keycap = key || container.appendChild(document.createElement('kbd'))
  keycap.textContent = shortcut
}

// Render label/value pairs as plain text, including user-provided resource names.
function renderDetails(container, content, heading) {
  const startIndex = heading ? 1 : 0
  if (container.childElementCount !== content.length * 2 + startIndex) {
    container.replaceChildren(
      ...content.flatMap(() => [document.createElement('span'), document.createElement('span')])
    )
    if (heading) container.prepend(document.createElement('strong'))
  }
  if (heading && container.firstElementChild.textContent !== heading) {
    container.firstElementChild.textContent = heading
  }
  content.forEach(({ label, value, prefix, suffix }, index) => {
    const key = container.children[startIndex + index * 2]
    const cell = key.nextElementSibling
    if (key.textContent !== label) key.textContent = label
    const text = (prefix || '') + value + (suffix ? ' ' + suffix : '')
    if (cell.textContent === text && cell.classList.contains('has-prefix') === !!prefix) return
    cell.classList.toggle('has-prefix', !!prefix)
    if (prefix) {
      const start = document.createElement('span')
      start.textContent = prefix
      const body = document.createElement('span')
      body.textContent = value
      cell.replaceChildren(start, body)
    } else {
      cell.textContent = value
    }
    if (suffix) {
      const end = document.createElement('span')
      end.className = 'button-tooltip__suffix'
      end.textContent = suffix
      const body = prefix ? cell.lastElementChild : cell
      body.append(' ', end)
    }
  })
}

// Keep the tooltip in the menu's DOM for hover and click-outside handlers.
// The browser's top layer lets it clear scrolling and transformed containers.
function setOutsidePanel(tooltip, panel, outside) {
  if (!tooltip.showPopover) {
    const host = outside ? document.body : panel
    if (tooltip.parentElement !== host) host.append(tooltip)
  } else if (outside && !tooltip.hasAttribute('popover')) {
    tooltip.popover = 'manual'
    tooltip.showPopover()
  } else if (!outside && tooltip.hasAttribute('popover')) {
    tooltip.removeAttribute('popover')
  }
}

function positionTooltip(trigger, tooltip, placement) {
  const boundary = trigger.closest(panelSelector)
  const preferRight = boundary?.dataset.tooltipBoundary === 'right'
  // A menu inside a popover must clear the popover's padding and border as well.
  const panel =
    preferRight && boundary.parentElement?.matches('.el-popper') ? boundary.parentElement : boundary
  const popup = preferRight || panel?.matches(popupSelector)
  const abovePanelItem = popup && !preferRight && placement === 'top'
  const explicitSide = placement === 'left' || placement === 'right'
  const host = panel || document.body
  host.append(tooltip)
  async function update() {
    if (!tooltip.isConnected) return
    const rect = panel?.getBoundingClientRect()
    const { clientWidth, clientHeight } = document.documentElement
    const width = rect ? Math.min(clientWidth, rect.right) - Math.max(0, rect.left) : clientWidth
    const height = rect ? Math.min(clientHeight, rect.bottom) - Math.max(0, rect.top) : clientHeight
    const outside = popup && (abovePanelItem || preferRight || width <= 320 || height <= 200)
    let padding = inset
    let reference = trigger
    let preferredPlacement = placement || 'bottom'
    let maxWidth = width - inset * 2
    let maxHeight = height - inset * 2
    if (popup) setOutsidePanel(tooltip, panel, outside)
    if (outside) {
      const item = trigger.getBoundingClientRect()
      const right = clientWidth - rect.right - inset - gap
      const left = rect.left - inset - gap
      // Let long descriptions wrap on the requested side before switching sides.
      const autoWidth = preferRight && right >= 120 ? Math.floor(right) : Math.max(left, right)
      const sideWidth = explicitSide ? { left, right }[placement] : autoWidth
      if (abovePanelItem) {
        // Long labels in the first row may extend past the dialog header.
        // Keep them above their pill and within the panel's horizontal edges.
        padding = {
          top: inset,
          bottom: inset,
          left: Math.max(0, rect.left) + inset,
          right: Math.max(0, clientWidth - rect.right) + inset
        }
        maxHeight = Math.max(36, item.top - inset - gap)
      } else if (placement === 'bottom') {
        // An explicit bottom hint clears the popover while staying centered on its button.
        reference = {
          contextElement: trigger,
          getBoundingClientRect: () => new DOMRect(item.left, rect.top, item.width, rect.height)
        }
        maxWidth = clientWidth - inset * 2
        maxHeight = Math.max(rect.top, clientHeight - rect.bottom) - inset - gap
      } else if (sideWidth >= 120) {
        preferredPlacement = explicitSide ? placement : 'right'
        // Line up with the field vertically, but clear the entire menu horizontally.
        reference = {
          contextElement: trigger,
          getBoundingClientRect: () => new DOMRect(rect.left, item.top, rect.width, item.height)
        }
        maxWidth = sideWidth
        maxHeight = clientHeight - inset * 2
        if (preferRight) {
          // A short search menu can have a longer hint. Let it extend away
          // from the input, including when the menu flips above the input.
          const extend = boundary.dataset.tooltipExtend
          padding = {
            top: extend === 'top' ? inset : Math.max(inset, rect.top),
            bottom: extend === 'bottom' ? inset : Math.max(inset, clientHeight - rect.bottom),
            left: inset,
            right: inset
          }
          maxHeight = clientHeight - padding.top - padding.bottom
        }
      } else {
        // Keep the hint close to its own trigger when the panel meets the viewport edge.
        maxWidth = clientWidth - inset * 2
        maxHeight = Math.max(item.top, clientHeight - item.bottom) - inset - gap
      }
    }
    tooltip.style.setProperty('--tooltip-width', Math.max(0, maxWidth) + 'px')
    tooltip.style.setProperty('--tooltip-height', Math.max(0, maxHeight) + 'px')
    const bounds = { boundary: outside ? [] : panel || [], padding }
    const middleware = [
      offset(gap),
      flip({
        ...bounds,
        crossAxis: false,
        fallbackAxisSideDirection: outside ? 'none' : 'end',
        // Keep an edge control's hint nearby when the viewport blocks that side.
        fallbackPlacements:
          outside && explicitSide && reference === trigger ? ['bottom', 'top'] : undefined
      }),
      shift({ ...bounds, crossAxis: !outside }),
      hide({ boundary: panel || [] })
    ]
    const {
      x,
      y,
      placement: side,
      middlewareData
    } = await computePosition(reference, tooltip, {
      strategy: 'fixed',
      placement: preferredPlacement,
      middleware
    })
    tooltip.style.left = Math.round(x) + 'px'
    tooltip.style.top = Math.round(y) + 'px'
    tooltip.dataset.side = side.split('-')[0]
    tooltip.style.visibility = middlewareData.hide?.referenceHidden ? 'hidden' : 'visible'
  }
  const stop = autoUpdate(trigger, tooltip, update)
  if (!panel) return stop

  // Resizing the panel may rewrap the tooltip, which autoUpdate also observes.
  let frame
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(update)
  })
  observer.observe(panel)
  return () => {
    cancelAnimationFrame(frame)
    observer.disconnect()
    stop()
  }
}

// Interpolate from the trigger to the full near edge of the side hint.
// Pointer events still reach the controls the user is travelling across.
function inHoverPolygon(item, hint, side, x, y) {
  const start = item.left + item.width / 2
  const end = side === 'right' ? hint.left : hint.right
  const progress = (x - start) / (end - start)
  if (progress < 0 || progress > 1) return false
  const top = item.top + (hint.top - item.top) * progress
  const bottom = item.bottom + (hint.bottom - item.bottom) * progress
  return y >= top - gap && y <= bottom + gap
}

export function createButtonTooltip(hidden) {
  const options = new WeakMap()
  let active
  let dismissal
  let dismissedRect
  let waitingForPointerMove = false

  function resumeHover() {
    waitingForPointerMove = false
  }

  function close() {
    if (!active) return
    const { timer, closeTimer, controller, stop, tooltip, target } = active
    active = null
    clearTimeout(timer)
    clearTimeout(closeTimer)
    controller.abort()
    stop?.()
    tooltip?.remove()
    if (tooltip) {
      const ids = target
        .getAttribute('aria-describedby')
        ?.split(/\s+/)
        .filter((id) => id !== tooltipId)
      if (ids?.length) target.setAttribute('aria-describedby', ids.join(' '))
      else target.removeAttribute('aria-describedby')
    }
  }

  function keepOpen() {
    clearTimeout(active?.closeTimer)
    document.removeEventListener('pointermove', crossGap, true)
  }

  // A side hint can be a whole row away from its trigger. Keep the path
  // hoverable without covering the buttons between them with an overlay.
  function inGap({ clientX, clientY }) {
    const { trigger, tooltip } = active
    if (!['left', 'right'].includes(tooltip?.dataset.side)) return false
    const item = trigger.getBoundingClientRect()
    const hint = tooltip.getBoundingClientRect()
    if (active.safePolygon) {
      return inHoverPolygon(item, hint, tooltip.dataset.side, clientX, clientY)
    }
    const between =
      (clientX >= item.right && clientX <= hint.left) ||
      (clientX <= item.left && clientX >= hint.right)
    return between && clientY >= item.top && clientY <= item.bottom
  }

  function waitInGap() {
    if (!active.safePolygon) return
    // If the pointer stops over a row, give its own hint time to take over.
    clearTimeout(active.closeTimer)
    active.closeTimer = setTimeout(close, TOOLTIP_SHOW_DELAY + closeDelay)
  }

  function crossGap(event) {
    if (inGap(event)) return waitInGap()
    keepOpen()
    active.closeTimer = setTimeout(close, closeDelay)
  }

  function pointerDown(event) {
    if (!active.tooltip?.contains(event.target)) return close()
    keepOpen()
    active.selecting = true
  }

  function pointerUp() {
    if (!active.selecting) return
    active.selecting = false
    if (!active.tooltip.matches(':hover') && !window.getSelection()?.toString()) close()
  }

  function keyDown(event) {
    if (event.key === 'Escape') {
      dismissal = AbortSignal.timeout(250)
      dismissedRect = active.tooltip?.getBoundingClientRect()
      // An intentional key press (e.g. Tab) ends focus restoration immediately.
      document.addEventListener(
        'keydown',
        () => {
          dismissal = null
        },
        {
          once: true,
          capture: true,
          signal: dismissal
        }
      )
    }
    const shortcut = options.get(active.trigger)?.shortcut
    if (
      ['Escape', 'Tab', 'Enter', ' '].includes(event.key) ||
      (shortcut && shortcut === event.key.toUpperCase())
    ) {
      close()
    }
  }

  function enter(event) {
    const trigger = event.currentTarget
    const focus = event.type === 'focusin'
    // Dismissing a popup can restore focus or reveal a new row under a stationary pointer.
    if (dismissal && !dismissal.aborted) {
      if (focus) return
      const { clientX: x, clientY: y } = event
      if (
        dismissedRect &&
        x >= dismissedRect.left &&
        x <= dismissedRect.right &&
        y >= dismissedRect.top &&
        y <= dismissedRect.bottom
      ) {
        return
      }
    }
    if (focus ? !event.target.matches(':focus-visible') : event.pointerType !== 'mouse') return
    if (focus && trigger !== event.target && options.has(event.target)) return
    const option = options.get(trigger)
    if (!option?.content || hidden() || active?.selecting) return
    // The replacement button can slide under a stationary pointer after a shortcut.
    if (
      event.type === 'pointerenter' &&
      (waitingForPointerMove ||
        (option.shortcut && document.activeElement?.hasAttribute('data-shortcut-focus')))
    ) {
      trigger.addEventListener('pointermove', enter, { once: true })
      return
    }
    // A real mouse move supersedes the shortcut's pending focus event.
    if (trigger === active?.trigger && event.type !== 'pointermove') return keepOpen()
    if (option.overflow && trigger.scrollWidth <= trigger.clientWidth) return
    // Row actions may attach their hint to a wrapper so disabled buttons work too.
    const delay =
      option.delay ??
      (trigger.matches('.table-action-trigger, .table-action-btn')
        ? TABLE_ACTION_TOOLTIP_SHOW_DELAY
        : TOOLTIP_SHOW_DELAY)
    // Passing over another action on the same row should not replace the hint.
    if (!focus && active && inGap(event)) {
      clearTimeout(active.timer)
      active.timer = setTimeout(() => {
        if (trigger.matches(':hover') && options.has(trigger)) open(trigger, trigger, option, 0)
      }, delay)
      return
    }
    open(trigger, focus ? event.target : trigger, option, delay, focus)
  }

  function open(trigger, target, option, delay, focus = false) {
    close()
    const controller = new AbortController()
    const capture = { signal: controller.signal, capture: true }
    document.addEventListener('pointerdown', pointerDown, capture)
    document.addEventListener('pointerup', pointerUp, capture)
    document.addEventListener('pointercancel', close, capture)
    document.addEventListener('keydown', keyDown, capture)
    if (option.hideOnScroll) {
      document.addEventListener(
        'scroll',
        (event) => {
          if (event.target.contains(trigger)) close()
        },
        capture
      )
    }
    window.addEventListener('blur', close, { signal: controller.signal })
    const timer = setTimeout(() => {
      if (
        hidden() ||
        // focusFromShortcut marks the new button just after focusin.
        (focus && target.hasAttribute('data-shortcut-focus')) ||
        !trigger.getClientRects().length ||
        trigger.matches('[aria-haspopup][aria-expanded="true"]') ||
        trigger.querySelector('[aria-haspopup][aria-expanded="true"]')
      ) {
        close()
        return
      }
      const current = options.get(trigger)
      const content = resolveContent(current, trigger)
      if (!content) return close()
      const tooltip = document.createElement('div')
      tooltip.id = tooltipId
      tooltip.className = 'button-tooltip'
      tooltip.setAttribute('role', 'tooltip')
      const label = document.createElement('span')
      renderContent(label, content, current)
      tooltip.append(label)
      tooltip.style.visibility = 'hidden'
      tooltip.addEventListener('pointerenter', keepOpen, { signal: controller.signal })
      tooltip.addEventListener('pointerleave', leave, { signal: controller.signal })
      const ids = target.getAttribute('aria-describedby')
      target.setAttribute('aria-describedby', ids ? ids + ' ' + tooltipId : tooltipId)
      active.tooltip = tooltip
      // Keep hover and keyboard focus on the control while aligning the
      // tooltip to its enclosing cell or chip.
      const anchor = option.anchorSelector
        ? trigger.closest(option.anchorSelector) || trigger
        : trigger
      active.stop = positionTooltip(anchor, tooltip, option.placement)
    }, delay)
    active = { controller, trigger, target, timer, safePolygon: option.safePolygon }
  }

  function leave(event) {
    event.currentTarget.removeEventListener('pointermove', enter)
    if (!active || active.selecting) return
    const { trigger, tooltip } = active
    if (trigger !== event.currentTarget && tooltip !== event.currentTarget) return
    if (!tooltip || event.type === 'focusout') return close()
    keepOpen()
    if (event.relatedTarget && inGap(event)) {
      waitInGap()
      document.addEventListener('pointermove', crossGap, {
        capture: true,
        signal: active.controller.signal
      })
      return
    }
    active.closeTimer = setTimeout(close, closeDelay)
  }

  function setOption(el, { value, arg, modifiers }) {
    const content = typeof value === 'string' ? value : value?.content
    const option = {
      content,
      heading: value?.heading,
      shortcut: value?.shortcut,
      delay: value?.delay,
      safePolygon: value?.safePolygon,
      hideOnScroll: value?.hideOnScroll,
      placement: arg,
      anchorSelector: modifiers.cell ? 'td' : value?.anchorSelector,
      verbatim: modifiers.overflow || modifiers.verbatim,
      overflow: modifiers.overflow
    }
    options.set(el, option)
    if (active?.trigger !== el) return
    const next = resolveContent(option, el)
    if (!next || hidden()) {
      close()
    } else if (active.tooltip) {
      renderContent(active.tooltip.firstElementChild, next, option)
    }
  }

  return {
    mounted(el, binding) {
      setOption(el, binding)
      el.addEventListener('pointerenter', enter)
      el.addEventListener('pointerleave', leave)
      el.addEventListener('focusin', enter)
      el.addEventListener('focusout', leave)
    },
    updated: setOption,
    beforeUnmount(el) {
      // A table can reflow several times while reloading after a shortcut.
      if (options.get(el)?.shortcut && el.matches(':hover')) {
        waitingForPointerMove = true
        document.addEventListener('pointermove', resumeHover, { once: true, capture: true })
      }
      if (active?.trigger === el) close()
      options.delete(el)
      el.removeEventListener('pointerenter', enter)
      el.removeEventListener('pointermove', enter)
      el.removeEventListener('pointerleave', leave)
      el.removeEventListener('focusin', enter)
      el.removeEventListener('focusout', leave)
    }
  }
}
