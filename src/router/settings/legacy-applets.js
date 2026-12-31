export function redirectLegacyAppletSettings(to) {
  if (typeof to.query.tab !== 'string') return
  const tab = ['VirtualApp', 'AppProvider'].find(
    (name) => name.toLowerCase() === to.query.tab.toLowerCase()
  )
  if (tab) {
    return {
      path: '/settings/virtual-apps',
      query: { ...to.query, tab },
      hash: to.hash,
      replace: true
    }
  }
}
