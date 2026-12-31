export function actionMenuProps(align, boundary) {
  // Popper measures the inner edge. Include the border when aligning to a control.
  const overflow = boundary ? { boundary, padding: -boundary.clientLeft } : { padding: 8 }
  return {
    placement: `bottom-${align}`,
    showArrow: false,
    popperOptions: {
      modifiers: [
        { name: 'offset', options: { offset: [0, 4] } },
        { name: 'flip', options: { fallbackPlacements: [`top-${align}`] } },
        { name: 'preventOverflow', options: overflow }
      ]
    }
  }
}

export const bulkActionMenuProps = actionMenuProps('start')
export const rowActionMenuProps = actionMenuProps('end')

// A pointer-opened dropdown keeps focus on its trigger. Consume Escape
// there so the same key does not also dismiss the surrounding drawer.
export function closeMenuOnEscape(event, dropdown) {
  if (event.currentTarget.getAttribute('aria-expanded') !== 'true') return
  event.stopPropagation()
  dropdown.handleClose()
}

// Align the menu to the visible icon or label, keeping the gap below the full hit area.
export function menuReference(trigger, target) {
  if (!trigger || !target) return trigger
  return {
    contextElement: trigger,
    getBoundingClientRect() {
      const { left, width } = target.getBoundingClientRect()
      const { top, height } = trigger.getBoundingClientRect()
      return new DOMRect(left, top, width, height)
    }
  }
}

function isDeleteAction(action) {
  return (
    action.id === 'delete' || /^(delete(_\w+)?|(action|sync)?deleteSelected)$/i.test(action.name)
  )
}

export function isDangerAction(action) {
  return action.type === 'danger' || isDeleteAction(action)
}

// Use the same lead action on the row and its detail drawer. A preferred
// action is a workflow choice, independent of Element Plus' button color.
export function orderRowActions(actions) {
  if (actions.length < 2) return actions
  const available = actions.filter(
    (item) => !item.disabled && !item.loading && !isDangerAction(item)
  )
  const first =
    actions.find((item) => item.fixedPrimary) ||
    available.find((item) => item.primary) ||
    available.find((item) => /^(edit|update)$/i.test(item.name)) ||
    available.find((item) => !/^(clone|remove)$/i.test(item.name)) ||
    available[0] ||
    actions.find((item) => !isDangerAction(item)) ||
    actions.find((item) => !isDeleteAction(item))
  if (!first || first === actions[0]) return actions
  return [first, ...actions.filter((item) => item !== first)]
}

// Group visible options only, so hidden actions never leave an orphan divider.
export function prepareActionMenu(actions) {
  const edits = []
  const regular = []
  const removals = []
  const danger = []
  const deletions = []
  for (const action of actions) {
    if (isDangerAction(action)) {
      const group = isDeleteAction(action) ? deletions : danger
      group.push(action)
    } else if (action.icon === 'action-remove' || action.name === 'remove') {
      removals.push(action)
    } else if (action.name === 'actionUpdateSelected' || action.name === 'UpdateSelected') {
      edits.push(action)
    } else {
      regular.push(action)
    }
  }
  const normal = [...edits, ...regular, ...removals]
  const destructive = [...danger, ...deletions].map((action, index) => ({
    ...action,
    class: [action.class, 'is-danger'],
    divided: normal.length > 0 && index === 0
  }))
  return [...normal, ...destructive]
}

export function filterPopperOptions({
  alignEdges = false,
  belowOnly = false,
  fallbackPlacements,
  getMinWidth,
  maxWidth = Infinity
} = {}) {
  const gap = 4
  const inset = 8
  const flip = { padding: inset }
  if (fallbackPlacements) flip.fallbackPlacements = fallbackPlacements
  return {
    modifiers: [
      {
        name: 'fitFilterMenu',
        enabled: true,
        phase: 'beforeRead',
        fn({ state }) {
          // Fit the scrollable list above or below the trigger before
          // Popper positions it. Applied conditions never move the menu.
          const { reference, popper } = state.elements
          const { top, bottom, left, right } = reference.getBoundingClientRect()
          if (getMinWidth) {
            const width = getMinWidth(state.placement)
            popper.style.minWidth = width
              ? Math.min(width, window.innerWidth - 2 * inset) + 'px'
              : ''
          }
          if (alignEdges) {
            // On narrow screens shrink only if neither edge can fit the menu.
            const room = Math.max(window.innerWidth - left, right) - inset
            popper.style.maxWidth = Math.min(maxWidth, Math.floor(room)) + 'px'
          }
          if (getMinWidth || alignEdges) state.rects.popper.width = popper.offsetWidth
          const below = window.innerHeight - bottom
          const space = (belowOnly ? below : Math.max(top, below)) - gap - inset
          popper.style.maxHeight = Math.floor(space) + 'px'
          state.rects.popper.height = popper.offsetHeight
        }
      },
      { name: 'offset', options: { offset: [0, gap] } },
      { name: 'flip', options: flip },
      { name: 'preventOverflow', options: { padding: inset, tether: !alignEdges } }
    ]
  }
}
