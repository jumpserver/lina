// Display and Enter use the same order. Only exact configuration keys outrank resources.
export function searchGroups(options, routes, matches, icons, t) {
  const groups = options.map(({ label, options }) => ({
    kind: 'resource',
    key: 'resource:' + label,
    label,
    items: options.map((source) => ({
      id: source.model + ':' + source.id,
      title: source.name,
      path: source.content,
      icon: icons[source.model] || 'el-icon-document',
      source
    }))
  }))
  if (routes.length) {
    groups.push({
      kind: 'route',
      key: 'routes',
      label: t('Routes'),
      items: routes.map((source) => ({
        id: source.path,
        title: source.menuTitle || source.title || source.name || source.path,
        path: source.breadcrumb || source.path,
        icon: source.icon || 'el-icon-location-outline',
        source
      }))
    })
  }
  const preview = matches
    .filter(
      ({ entry }) => entry.type !== 'page' || !routes.some((route) => route.path === entry.route)
    )
    .slice(0, 3)
  if (preview.length) {
    const group = {
      kind: 'settings',
      key: 'settings',
      label: t('Settings'),
      items: preview.map(({ entry, path }) => ({
        id: entry.id,
        title: entry.title,
        path: path || entry.path.slice(1).join(' › '),
        icon: entry.menu.icon,
        source: entry
      }))
    }
    if (preview[0].exactVariable) groups.unshift(group)
    else groups.push(group)
  }
  return groups
}
