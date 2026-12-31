// Hidden routes can point to a different sidebar entry, e.g. a form's list page.
export function pageMenuIcon(router, route) {
  const activeMenu = route.meta?.activeMenu
  if (activeMenu && router) {
    const icon = router.resolve(activeMenu).meta?.icon
    if (icon) return icon
  }
  // Grouped menus can put the icon on the default (list) child or on its parent.
  for (const record of [...(route.matched || [])].reverse()) {
    const list = record.children?.find((child) => child.path === '' && child.meta?.icon)
    const icon = list?.meta.icon || record.meta?.icon
    if (icon) return icon
  }
  return route.meta?.icon || ''
}
