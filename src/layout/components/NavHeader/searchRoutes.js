const MAX_ROUTE_SUGGESTIONS = 5

function normalizePath(path) {
  if (!path) return ''
  if (isExternalPath(path)) return path
  const normalized = path.startsWith('/') ? path : `/${path}`
  const collapsed = normalized.replace(/\/{2,}/g, '/')
  return collapsed.length > 1 ? collapsed.replace(/\/+$/, '') : collapsed
}

function isExternalPath(path) {
  return /^https?:\/\//i.test(path)
}

function resolveRoutePath(route, parentPath) {
  if (route.meta?.fullPath) {
    return normalizePath(route.meta.fullPath)
  }

  const path = route.path || ''
  if (!path) return normalizePath(parentPath)
  if (path.startsWith('/')) return normalizePath(path)
  return normalizePath(`${parentPath}/${path}`)
}

function isDynamicPath(path) {
  return /(^|\/):[^/]+/.test(path)
}

function isSearchableRoute(route, path) {
  if (!path || path === '/') return false
  if (route.meta?.external) return false
  if (isExternalPath(route.path) || isExternalPath(path)) return false
  if (route.meta?.action && route.meta.action !== 'list') return false
  if (isDynamicPath(path)) return false
  return !Array.isArray(route.children)
}

export function collectSearchRoutes(routes, parentPath = '') {
  const suggestions = new Map()

  const walk = (items, basePath, parentIcon) => {
    for (const route of items || []) {
      if (!route || route.hidden === true || route.meta?.hidden === true) continue

      const path = resolveRoutePath(route, basePath)
      if (isSearchableRoute(route, path)) {
        const suggestion = {
          name: route.name,
          path,
          title: route.meta?.title
        }
        // Match SidebarItem when a list page uses its parent menu's icon.
        const icon = route.meta?.icon || parentIcon
        if (icon) suggestion.icon = icon
        const existing = suggestions.get(path)
        if (!existing || (!existing.title && suggestion.title)) {
          suggestions.set(path, suggestion)
        }
      }

      if (route.children?.length) {
        walk(route.children, path, route.meta?.icon)
      }
    }
  }

  walk(routes, parentPath)
  return [...suggestions.values()]
}

export function filterSearchRoutes(routes, query, limit = MAX_ROUTE_SUGGESTIONS) {
  const keyword = String(query || '')
    .trim()
    .toLowerCase()

  if (!keyword) return []

  return (routes || [])
    .filter((route) => {
      return [route.title, route.name, route.path].some((value) => {
        return String(value || '')
          .toLowerCase()
          .includes(keyword)
      })
    })
    .slice(0, limit)
}
