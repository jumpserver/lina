// A page can keep its tabs on top or promote them to peers of its sidebar entry.
// The user's top-tab layout always takes precedence over sidebar preferences.
export function tabPlacement(layout, meta) {
  return layout === 'tabs' ? 'top' : meta?.sidebarTabs || 'nested'
}
