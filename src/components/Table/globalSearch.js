// List destinations belong with their picker labels and icons. Check the
// API path as well as the tab so a nested table cannot consume a link.
const resources = {
  User: { icon: 'nav-user', api: 'users/users' },
  UserGroup: { icon: 'nav-user-group', api: 'users/groups' },
  Asset: { icon: 'nav-monitors', api: 'assets/assets', tab: 'all' },
  Account: {
    label: 'BaseAccount',
    icon: 'nav-key',
    api: 'accounts/accounts',
    routes: ['AssetAccountList'],
    tab: 'AccountList'
  },
  AssetPermission: {
    label: 'BaseAssetPermission',
    icon: 'nav-shield',
    api: 'perms/asset-permissions'
  },
  Zone: { icon: 'nav-map-pin', api: 'assets/zones', aliases: ['domain'] },
  AccountTemplate: {
    label: 'BaseAccountTemplate',
    icon: 'nav-key-list',
    api: 'accounts/account-templates'
  },
  CommandFilterACL: {
    label: 'CommandFilter',
    icon: 'nav-command-filter',
    api: 'acls/command-filter-acls',
    tab: 'CommandFilterACL'
  },
  CommandGroup: {
    icon: 'nav-command-group',
    api: 'acls/command-groups',
    routes: ['CommandFilterACLList', 'CommandGroupList'],
    tab: 'CommandGroup'
  }
}

function listRoutes(model) {
  return resources[model]?.routes || [model + 'List']
}

export const workbenchAssets = { name: 'ConnectAssets', api: '/api/v1/perms/users/self/assets/' }

// List help and global search should use the same translated resource names.
// OPTIONS can identify a view by its class name or by DRF's humanized name.
export function listResourceKey(url, viewName = '') {
  const path = (url || '').split(/[?#]/, 1)[0].replace(/\/?$/, '/')
  const model = Object.keys(resources).find((key) => path === '/api/v1/' + resources[key].api + '/')
  if (model) return resources[model].label || model
  if (
    path === workbenchAssets.api ||
    /^\/api\/v1\/perms\/users\/self\/nodes\/[^/]+\/assets\/$/.test(path)
  ) {
    return 'Asset'
  }
  if (path === '/api/v1/accounts/account-risks/') return 'RiskDetection'
  const name = viewName.replace(/\s+/g, '').replace(/(?:ViewSet|List|Api|API)$/, '')
  return name === 'VirtualAccount' ? 'VirtualAccounts' : name
}

export function resourceTypeNames({ model, title }) {
  return [title, model, ...(resources[model]?.aliases || [])]
}

export function resourcePresentation(model, router, t) {
  const { label = model, icon = 'nav-grid', api, tab } = resources[model] || {}
  const name = api && listRoutes(model).find((route) => router.hasRoute(route))
  const list = name
    ? { name, tab }
    : model === 'Asset' && router.hasRoute(workbenchAssets.name)
      ? workbenchAssets
      : undefined
  return { title: t(label).trim(), icon, list }
}

export function resourceListTarget(list, oid, search) {
  return {
    name: list.name,
    query: { oid, tab: list.tab, _globalSearch: JSON.stringify(search) }
  }
}

export function resourceFieldLabels(t) {
  return {
    id: t('ID'),
    name: t('Name'),
    username: t('Username'),
    comment: t('Comment'),
    address: t('Address'),
    platform: t('Platform'),
    asset__name: t('AssetName'),
    asset__address: t('assetAddress')
  }
}

export function isGlobalSearch(value) {
  return !!(
    value &&
    typeof value.model === 'string' &&
    Object.hasOwn(resources, value.model) &&
    typeof value.q === 'string' &&
    Array.isArray(value.filters) &&
    value.filters.length <= 8 &&
    value.filters.every((item) => typeof item === 'string' && /^[a-z_]+[:=].+$/u.test(item)) &&
    (value.q.trim() || value.filters.length)
  )
}

export function linkedGlobalSearch(route, activeTab) {
  const raw = route.query._globalSearch
  if (typeof raw !== 'string') return
  try {
    const search = JSON.parse(raw)
    if (!isGlobalSearch(search)) return
    const { model } = search
    if (model === 'Asset' && route.name === workbenchAssets.name) {
      return { search, api: workbenchAssets.api, raw }
    }
    const { tab, api } = resources[model]
    if (!listRoutes(model).includes(route.name)) return
    if (tab && tab !== activeTab) return
    return { search, api: '/api/v1/' + api + '/', raw }
  } catch {
    // Ignore invalid deep links and leave the list's own preferences intact.
  }
}
