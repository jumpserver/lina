import { scopedLocalStorage } from '../../../utils/storage.js'

export function selectionKey(user, org, workspace) {
  return user && org && workspace ? `ops.quick.selections:${user}:${org}:${workspace}` : ''
}

export function recentSelections(key) {
  if (!key) return []
  try {
    const groups = JSON.parse(scopedLocalStorage.getItem(key))
    if (!Array.isArray(groups)) return []
    return groups
      .filter(
        (group) =>
          Array.isArray(group) &&
          group.length &&
          group.every(
            (row) =>
              row &&
              typeof row.id === 'string' &&
              typeof row.name === 'string' &&
              typeof row.account === 'string' &&
              typeof row.checked === 'boolean'
          ) &&
          new Set(group.map((row) => row.id)).size === group.length
      )
      .slice(0, 3)
  } catch {
    return []
  }
}

export function rememberSelection(key, rows) {
  if (!key || !rows.length) return []
  const current = rows.map(({ id, name, account, checked }) => ({ id, name, account, checked }))
  const ids = new Set(current.map((row) => row.id))
  const others = recentSelections(key).filter(
    (group) => group.length !== ids.size || !group.every((row) => ids.has(row.id))
  )
  const groups = [current, ...others.slice(0, 2)]
  scopedLocalStorage.setItem(key, JSON.stringify(groups))
  return groups
}
