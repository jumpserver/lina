// Drawers may carry only the detail route name. Never use the background list's icon.
export function detailMenuIcon(router, route, id) {
  if (!route) return ''
  let current = route
  if (!route.matched?.length && route.name && router?.hasRoute(route.name)) {
    current = router.resolve({
      name: route.name,
      params: { ...route.params, id: route.params?.id || id || '0' }
    })
  }
  const activeMenu = current.meta?.activeMenu
  if (activeMenu && router) {
    const icon = router.resolve(activeMenu).meta?.icon
    if (icon) return icon
  }
  // Settings and other grouped menus can put the icon on the default (list) child.
  for (const record of [...(current.matched || [])].reverse()) {
    const list = record.children?.find((child) => child.path === '' && child.meta?.icon)
    const icon = list?.meta.icon || record.meta?.icon
    if (icon) return icon
  }
  return current.meta?.icon || ''
}
