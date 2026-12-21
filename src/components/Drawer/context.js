export const TAB_NAVIGATION_CONTEXT = Symbol('tabNavigationContext')
export const DRAWER_RUNTIME_CONTEXT = Symbol('drawerRuntimeContext')
// Lets the page inside a drawer replace the plain title with its own header (see GenericDetailPage).
export const DRAWER_HEADER_CONTEXT = Symbol('drawerHeaderContext')

export const TAB_NAVIGATION_SCOPE = Object.freeze({
  LOCAL: 'local',
  ROUTE: 'route',
  DRAWER: 'drawer'
})
