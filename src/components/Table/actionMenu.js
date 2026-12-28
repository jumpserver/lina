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

// Keep the configured order within each group.
export function prepareActionMenu(actions) {
  const edits = []
  const regular = []
  const removals = []
  const deletions = []
  for (const action of actions) {
    if (
      action.icon === 'action-delete' ||
      action.name === 'delete' ||
      action.name === 'SyncDeleteSelected'
    ) {
      deletions.push({ ...action, class: [action.class, 'is-danger'] })
    } else if (action.icon === 'action-remove' || action.name === 'remove') {
      removals.push(action)
    } else if (action.name === 'actionUpdateSelected' || action.name === 'UpdateSelected') {
      edits.push(action)
    } else {
      regular.push(action)
    }
  }
  return [...edits, ...regular, ...removals, ...deletions]
}

export function filterPopperOptions({
  alignEdges = false,
  belowOnly = false,
  maxWidth = Infinity
} = {}) {
  const gap = 4
  const inset = 8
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
          if (alignEdges) {
            // On narrow screens shrink only if neither edge can fit the menu.
            const room = Math.max(window.innerWidth - left, right) - inset
            popper.style.maxWidth = Math.min(maxWidth, Math.floor(room)) + 'px'
            state.rects.popper.width = popper.offsetWidth
          }
          const below = window.innerHeight - bottom
          const space = (belowOnly ? below : Math.max(top, below)) - gap - inset
          popper.style.maxHeight = Math.floor(space) + 'px'
          state.rects.popper.height = popper.offsetHeight
        }
      },
      { name: 'offset', options: { offset: [0, gap] } },
      { name: 'flip', options: { padding: inset } },
      { name: 'preventOverflow', options: { padding: inset, tether: !alignEdges } }
    ]
  }
}
