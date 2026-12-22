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
