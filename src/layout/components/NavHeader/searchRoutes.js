export const MAX_ROUTE_SUGGESTIONS = 5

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
  if (route.meta?.external || route.meta?.externalAction) return false
  if (isExternalPath(route.path) || isExternalPath(path)) return false
  if (route.meta?.action && route.meta.action !== 'list') return false
  if (isDynamicPath(path)) return false
  return !Array.isArray(route.children)
}

function addPageTabs(suggestions, page, tabs) {
  // A lone tab is rendered as the page title by both navigation layouts.
  if (tabs.length < 2) return
  const queryKey = page.name === 'AuditReportCenter' ? 'theme' : 'tab'
  const label = page.menuTitle || page.title
  const breadcrumb = [page.breadcrumb, label].filter(Boolean).join(' › ')
  for (const tab of tabs) {
    if (tab.disabled || !tab.name || !tab.title || tab.title === label) continue
    const path = `${page.path}?${queryKey}=${encodeURIComponent(tab.name)}`
    suggestions.set(path, {
      name: tab.name,
      path,
      title: tab.title,
      icon: tab.icon || page.icon,
      breadcrumb: tab.flat ? page.breadcrumb : breadcrumb
    })
  }
}

export function collectSearchRoutes(routes, parentPath = '', getTabs) {
  const suggestions = new Map()

  const walk = (items, basePath, parentIcon, parents = []) => {
    for (const route of items || []) {
      if (!route || route.meta?.hidden === true) continue
      // A default list can be hidden to avoid duplicating its visible menu entry.
      const defaultList = route.path === '' && route.meta?.showInSearch
      if (typeof route.hidden === 'function' ? route.hidden() : route.hidden && !defaultList) {
        continue
      }

      // View switchers are gated by the organizations available to the user.
      // Profile, tickets and settings are reached through the header instead.
      const showView = route.meta?.showNavSwitcher
      if (typeof showView === 'function' && !showView()) continue

      const path = resolveRoutePath(route, basePath)
      const label = route.meta?.menuTitle || route.meta?.title
      if (isSearchableRoute(route, path)) {
        const suggestion = {
          name: route.name,
          path,
          title: route.meta?.title
        }
        if (label && label !== suggestion.title) suggestion.menuTitle = label
        const trail =
          parents.length > 1 && [label, suggestion.title].includes(parents.at(-1))
            ? parents.slice(0, -1)
            : parents
        if (trail.length) suggestion.breadcrumb = trail.join(' › ')
        // Match SidebarItem when a list page uses its parent menu's icon.
        const icon = route.meta?.icon || parentIcon
        if (icon) suggestion.icon = icon
        const existing = suggestions.get(path)
        if (!existing || (!existing.title && suggestion.title)) {
          suggestions.set(path, suggestion)
          if (getTabs && route.name) {
            addPageTabs(suggestions, suggestion, getTabs(route.name, route.meta))
          }
        }
      }

      if (route.children?.length) {
        const trail = label && label !== parents.at(-1) ? [...parents, label] : parents
        const count = suggestions.size
        walk(route.children, path, route.meta?.icon, trail)
        // Only offer a view as a shortcut when it contains an accessible page.
        if (
          (route.meta?.type === 'view' || typeof showView === 'function') &&
          label &&
          suggestions.size > count &&
          !suggestions.has(path)
        ) {
          suggestions.set(path, { name: route.name, path, title: label, icon: route.meta.icon })
        }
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

  const terms = keyword.split(/\s+/)
  const matches = []
  for (const route of routes || []) {
    // Search localized titles and the stable identifiers behind pages and commands.
    const labels = [route.menuTitle, route.title, route.name, route.value ?? route.id]
      .filter(Boolean)
      .map((label) => String(label).toLowerCase())
    const text = [...labels, route.breadcrumb, route.path].join(' ').toLowerCase()
    if (!terms.every((term) => text.includes(term))) continue
    // Keep the sidebar order for ties, with exact menu names ahead of path-only matches.
    let rank = 3
    if (labels.includes(keyword)) rank = 0
    else if (labels.some((label) => label.startsWith(keyword))) rank = 1
    else if (labels.some((label) => terms.some((term) => label.includes(term)))) rank = 2
    matches.push({ route, rank })
  }
  return matches
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map(({ route }) => route)
}
