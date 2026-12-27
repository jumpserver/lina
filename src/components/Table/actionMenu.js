function actionMenuProps(align) {
  return {
    placement: `bottom-${align}`,
    showArrow: false,
    popperOptions: {
      modifiers: [
        { name: 'offset', options: { offset: [0, 4] } },
        { name: 'flip', options: { fallbackPlacements: [`top-${align}`] } },
        { name: 'preventOverflow', options: { padding: 8 } }
      ]
    }
  }
}

export const bulkActionMenuProps = actionMenuProps('start')
export const rowActionMenuProps = actionMenuProps('end')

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

export function filterPopperOptions({ alignEdges = false } = {}) {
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
            popper.style.maxWidth = Math.floor(room) + 'px'
            state.rects.popper.width = popper.offsetWidth
          }
          const space = Math.max(top, window.innerHeight - bottom) - gap - inset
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
