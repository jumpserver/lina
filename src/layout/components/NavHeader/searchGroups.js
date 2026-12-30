export const searchPrefixes = { menu: '#', resource: '/', settings: '@', command: '>' }

export function prefixedMode(text) {
  // Accept full-width symbols without changing the user's query.
  const prefix = text.charAt(0).normalize('NFKC')
  return Object.keys(searchPrefixes).find((mode) => searchPrefixes[mode] === prefix)
}

// Preserve server ranking and recent-visit order, even with an older search API.
export function limitResources(results, selectedModel) {
  if (selectedModel) return results.filter(({ model }) => model === selectedModel).slice(0, 10)

  const counts = new Map()
  return results.filter(({ model }) => {
    const count = counts.get(model) || 0
    if (count >= 5) return false
    counts.set(model, count + 1)
    return true
  })
}

function resourceItem(source, resourceMap, { includeType, showId } = {}) {
  const type = resourceMap[source.model]
  const label = type?.title || source.model_label
  const details = [includeType && label, showId && source.id, source.content]
  return {
    id: source.model + ':' + source.id,
    kind: 'resource',
    canConnect: source.model === 'Asset' && source.can_connect === true,
    title: source.name,
    path: details.filter(Boolean).join(' · ') || label,
    icon: type?.icon || 'nav-grid',
    source
  }
}

function routeItem(source, t) {
  return {
    id: source.path,
    kind: 'route',
    title: source.menuTitle || source.title || source.name || source.path,
    path: source.breadcrumb || t('Navigation'),
    icon: source.icon || 'nav-layout-sidebar',
    source
  }
}

function settingRoute(entry) {
  if (entry.type === 'page') return entry.route
  if (entry.type === 'tab') return entry.route + '?tab=' + encodeURIComponent(entry.tab)
}

// Give matching settings pages and tabs one entry in the leading settings group.
export function preferSettingPages(routes, matches) {
  const pages = new Set(matches.map(({ entry }) => settingRoute(entry)))
  const isSetting = (route) => route.path.startsWith('/settings/')
  return routes
    .filter((route) => !pages.has(route.path))
    .sort((a, b) => Number(isSetting(b)) - Number(isSetting(a)))
}

function settingItem(entry, reason, t) {
  const path = [...entry.path]
  if (path.at(-1) === entry.title) path.pop()
  const context = path.join(' › ') || t('Settings')
  const hint = entry.service?.enabled === false ? t('AuthIntegrations.Disabled') : entry.condition
  return {
    id: entry.id,
    kind: 'settings',
    title: entry.title,
    path: [context, reason, hint].filter(Boolean).join(' · '),
    icon: entry.menu.icon || 'nav-setting',
    source: entry
  }
}

export function searchGroups(options, routes, matches, resourceMap, t, settingsLimit = 3) {
  const groups = options.map(({ label, options, more, showId }) => ({
    kind: 'resource',
    key: 'resource:' + options[0].model,
    label,
    more,
    items: options.map((source) => resourceItem(source, resourceMap, { showId }))
  }))
  if (routes.length) {
    groups.push({
      kind: 'route',
      key: 'routes',
      label: t('Routes'),
      items: routes.map((source) => routeItem(source, t))
    })
  }
  const settings = matches.filter(({ entry }) => {
    const path = settingRoute(entry)
    return !path || !routes.some((route) => route.path === path)
  })
  if (settings.length) {
    const group = {
      kind: 'settings',
      key: 'settings',
      label: t('Settings'),
      items: settings
        .slice(0, settingsLimit)
        .map(({ entry, reason }) => settingItem(entry, reason, t))
    }
    if (settings[0].exactVariable) groups.unshift(group)
    else groups.push(group)
  }
  return groups
}

// Rank only the menu pages already available to this user and organization.
const commonMenus = [
  'UserList',
  'AssetList',
  'AssetAccountList',
  'UserGroupList',
  'AssetPermissionList',
  'ConnectAssets',
  'SessionList',
  'CommandList',
  'AdminDashboard',
  'MyTicketList',
  'AssignedTicketList',
  'AccountTemplateList',
  'ZoneList',
  'LabelList',
  'RoleList',
  'Basic'
]

export function navigationGroups(
  { visits, routes, currentPage, entries, resources, resourceMap },
  t
) {
  const available = new Map(routes.map((route) => [route.path, routeItem(route, t)]))
  for (const resource of resources) {
    const item = resourceItem(resource, resourceMap, { includeType: true })
    available.set(item.id, item)
  }
  for (const entry of entries || []) {
    const id = 'setting:' + entry.id
    if (!visits.includes(id)) continue
    // A settings page or tab may also have been visited via the menu.
    available.set(id, available.get(settingRoute(entry)) || settingItem(entry, '', t))
  }
  const recent = new Set(visits.map((id) => available.get(id)).filter(Boolean))
  // The initial route is registered on mount, even on the very first login.
  if (recent.size === 1) recent.delete(available.get(currentPage))
  const groups = []
  if (recent.size) {
    groups.push({ key: 'recent', label: t('GlobalSearch.RecentPages'), items: [...recent] })
  }

  if (recent.size >= 8) return groups

  const pages = routes.filter((route) => route.title && !route.path.includes('?'))
  const byName = new Map(pages.map((route) => [route.name, route]))
  const candidates = new Set([...commonMenus.map((name) => byName.get(name)), ...pages, ...routes])
  const common = []
  for (const page of candidates) {
    if (!page?.title || !page.path.slice(1).includes('/')) continue
    const item = available.get(page.path)
    if (!recent.has(item)) common.push(item)
    if (common.length + recent.size >= 16) break
  }
  if (common.length) {
    groups.push({ key: 'common', label: t('Routes'), items: common })
  }
  return groups
}

export function resourceGroups(types, recent, resourceMap, t) {
  const groups = []
  if (types.length) {
    groups.push({
      key: 'resource-types',
      label: t('ResourceType'),
      items: types.map(({ model, title, icon }) => ({
        kind: 'resource-type',
        id: model,
        title,
        icon,
        query: searchPrefixes.resource + ' ' + title
      }))
    })
  }
  if (recent.length) {
    groups.push({
      key: 'recent',
      label: t('GlobalSearch.RecentPages'),
      items: recent.map((resource) => resourceItem(resource, resourceMap, { includeType: true }))
    })
  }
  return groups
}

export function helpGroups({ searchMode, canSearchAll, canSearchSettings, resourceTypes }, t) {
  const modes = []
  const examples = []
  const help = (title, mode, example) => {
    const query = example ? searchPrefixes[mode] + ' ' + example : searchPrefixes[mode]
    return { kind: 'help', id: query, title, query }
  }
  const menu = help(t('GlobalSearch.MenuExample'), 'menu', t('User'))
  if (searchMode === 'menu') {
    return [{ key: 'menu', label: t('GlobalSearch.MenuPrompt'), items: [menu] }]
  }
  modes.push(help(t('GlobalSearch.MenusMode'), 'menu'))
  examples.push(menu)
  if (canSearchAll) {
    modes.push(help(t('GlobalSearch.ResourcesMode'), 'resource'))
    examples.push(help(t('GlobalSearch.ResourceExample'), 'resource', 'admin'))
    const user = resourceTypes.find((type) => type.model === 'User')
    if (user?.fields.username === 'icontains') {
      examples.push(
        help(
          t('GlobalSearch.FieldExample'),
          'resource',
          user.title + ' ' + t('Username') + ':admin'
        )
      )
    }
    const asset = resourceTypes.find((type) => type.model === 'Asset')
    if (asset?.fields.platform === 'exact' && asset.fields.name === 'icontains') {
      const example = asset.title + ' ' + t('Platform') + '=Linux AND name:web'
      examples.push(help(t('GlobalSearch.AndExample'), 'resource', example))
    }
  }
  if (canSearchSettings) {
    modes.push(help(t('GlobalSearch.SettingsMode'), 'settings'))
    examples.push(help(t('GlobalSearch.SettingsExample'), 'settings', 'LDAP'))
  }
  modes.push(help(t('GlobalSearch.CommandsMode'), 'command'))
  examples.push(help(t('GlobalSearch.CommandExample'), 'command', t('ColorMode')))
  return [
    { key: 'modes', label: t('GlobalSearch.Modes'), items: modes },
    { key: 'examples', label: t('GlobalSearch.Examples'), items: examples }
  ]
}
