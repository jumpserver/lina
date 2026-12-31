// Display helpers shared by the asset pool and asset request tables.

export function formatGrantTarget(grant) {
  if (grant?.asset) {
    const { name, address } = grant.asset
    return address ? `${name}(${address})` : name
  }
  if (grant?.node) return grant.node.full_value || grant.node.name
  return '-'
}

// BitChoices fields come back as [{ value, label }].
export function formatLabels(items) {
  return (Array.isArray(items) ? items : []).map((item) => item?.label || item).join(', ')
}

// Related users ({ id, name, username }) as "name(username)" separated by commas.
export function formatUserNames(users) {
  return (Array.isArray(users) ? users : [])
    .map((user) => {
      if (!user || typeof user !== 'object') return user || ''
      if (user.name && user.username && user.name !== user.username) {
        return `${user.name}(${user.username})`
      }
      return user.name || user.username || ''
    })
    .filter(Boolean)
    .join(', ')
}
