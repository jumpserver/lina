import { copyText } from '@/utils/common/index'
import { hasPermission } from '@/utils/jms/permission'
import { getThemeOptions } from '@/utils/theme/mode'
import { orderedOrgs, orgIcon, orgType } from './organizationOptions'
import { searchPrefixes } from './searchGroups'
import { helpDocumentUrl, openDownloads, openHeaderLink, webTerminalUrl } from './headerLinks'

// The workbench route tree has already been filtered by both parent and child permissions.
function fileManagerRoute(views) {
  const workbench = views.find((view) => view.name === 'workbench')
  if (!workbench?.meta.showNavSwitcher()) return
  const assets = workbench.children?.find((route) => route.name === 'MyAssets')
  return assets?.children?.find(
    (route) => route.meta.external && route.path.endsWith('/luna/files')
  )
}

// Keep the organization list out of the main command list, even for large tenants.
export function organizationQuery(keyword, t) {
  const parts = keyword.match(/^([^:：]+)[:：](.*)$/)
  if (!parts) return
  const names = [
    t('ChangeOrganization'),
    t('Organization'),
    'org',
    'organization',
    'switch organization'
  ]
  if (names.some((name) => name.toLowerCase() === parts[1].trim().toLowerCase())) {
    return parts[2].trim().toLowerCase()
  }
}

export function organizationCommands(orgs) {
  return orderedOrgs(orgs).map((org) => ({
    kind: 'organization',
    id: org.id,
    title: org.name,
    icon: org.icon || orgIcon(org)
  }))
}

export function searchCommands(store, t, { organizationEnabled, switchableViews, switchableOrgs }) {
  const { themeMode, navigationLayout, sidebar } = store.getters
  const modeNames = { light: t('GlobalSearch.LightMode'), dark: t('GlobalSearch.DarkMode') }
  const commands = getThemeOptions(t)
    .filter(({ value }) => value !== themeMode)
    .map(({ value, label, icon }) => ({
      kind: 'command',
      id: value,
      name: modeNames[value],
      title: label,
      path: t('ColorMode'),
      icon,
      run: () => store.dispatch('settings/setThemeMode', value)
    }))

  const tabs = navigationLayout !== 'tabs'
  const layout = tabs ? 'tabs' : 'sidebar'
  commands.push(
    {
      kind: 'command',
      id: layout,
      title: tabs ? t('NavigationLayout.Tabs') : t('NavigationLayout.Sidebar'),
      path: t('NavigationLayout.Title'),
      icon: 'nav-layout-' + layout,
      run: () => store.commit('users/SET_NAVIGATION_LAYOUT', layout)
    },
    {
      kind: 'command',
      id: 'toggle-sidebar',
      title: sidebar.opened ? t('CollapseSidebar') : t('ExpandSidebar'),
      path: t('NavigationLayout.Title'),
      icon: sidebar.opened ? 'sidebar-panel-expanded' : 'sidebar-panel',
      run: () => store.dispatch('app/toggleSideBar')
    }
  )

  const { currentOrg, usingOrgs, viewRoutes, publicSettings } = store.getters
  if (switchableOrgs.length) {
    commands.push({
      kind: 'org-picker',
      id: 'switch-org',
      name: 'switch organization',
      title: t('ChangeOrganization'),
      path: currentOrg?.name || t('Organization'),
      icon: 'nav-buildings',
      query: searchPrefixes.command + ' ' + t('ChangeOrganization') + ':'
    })
  }
  for (const view of switchableViews) {
    commands.push({
      kind: 'view',
      id: view.name,
      name: 'switch view ' + view.name,
      title: t('GlobalSearch.SwitchToView', { view: view.meta.title }),
      path: t('GlobalSearch.SwitchView'),
      icon: view.meta.icon
    })
  }
  if (hasPermission('rbac.view_webterminal')) {
    commands.push({
      kind: 'command',
      id: 'web-terminal',
      name: 'web terminal',
      title: t('GlobalSearch.OpenWebTerminal'),
      path: t('Navigation'),
      icon: 'nav-web-terminal',
      run: () => openHeaderLink(webTerminalUrl(currentOrg?.id))
    })
  }
  const files = fileManagerRoute(viewRoutes)
  if (files) {
    commands.push({
      kind: 'command',
      id: 'file-manager',
      name: 'file manager',
      title: t('GlobalSearch.OpenFileManager'),
      path: [t('Workbench'), t('MyAssets')].join(' › '),
      icon: files.meta.icon,
      run: () => openHeaderLink(files.path)
    })
  }
  const org = organizationEnabled && usingOrgs.find(({ id }) => id && id === currentOrg?.id)
  if (org && !['global', 'system'].includes(orgType(org))) {
    commands.push({
      kind: 'command',
      id: 'copy-org-id',
      name: 'copy org id',
      title: t('GlobalSearch.CopyOrgId'),
      path: org.name,
      icon: 'action-copy',
      run: () => copyText(org.id)
    })
  }
  commands.push({
    kind: 'command',
    id: 'downloads',
    name: 'downloads',
    title: t('GlobalSearch.OpenDownloads'),
    path: t('Help'),
    icon: 'help-download',
    run: openDownloads
  })
  const docs = helpDocumentUrl(publicSettings)
  if (docs) {
    commands.push({
      kind: 'command',
      id: 'docs',
      name: 'docs',
      title: t('GlobalSearch.OpenDocs'),
      path: t('Help'),
      icon: 'help-book',
      run: () => openHeaderLink(docs)
    })
  }
  return commands
}
