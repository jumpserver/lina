import { pageMenuIcon } from '../Page/menuIcon.js'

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
  return pageMenuIcon(router, current)
}
