import { copyText } from '@/utils/common/index'
import { hasPermission } from '@/utils/jms/permission'
import { getThemeOptions } from '@/utils/theme/mode'
import { orderedOrgs, orgIcon, orgType } from './organizationOptions'
import { searchPrefixes } from './searchGroups'
import { filterSearchRoutes } from './searchRoutes'
import { currentLanguage, switchLanguage } from './languageOptions'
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

// Keep long lists out of the command menu until the user opens a picker.
export function commandPicker(keyword, t, context) {
  const parts = keyword.match(/^([^:：]+)[:：](.*)$/)
  if (!parts) return
  const key = parts[1].trim().toLowerCase()
  const query = parts[2].trim().toLowerCase()
  const matches = (...names) => names.some((name) => name.toLowerCase() === key)
  if (
    context.switchableOrgs.length &&
    matches(
      t('ChangeOrganization'),
      t('Organization'),
      'org',
      'organization',
      'switch organization'
    )
  ) {
    return {
      key: 'organizations',
      label: t('ChangeOrganization'),
      query,
      items: context.orgCommands.filter((item) => item.title.toLowerCase().includes(query))
    }
  }
  if (
    context.languages.items.length &&
    matches(t('GlobalSearch.SwitchLanguage'), t('Language'), 'lang', 'language', 'switch language')
  ) {
    return {
      key: 'languages',
      label: t('GlobalSearch.SwitchLanguage'),
      query,
      items: matchingLanguages(context.languages.items, languageKey(query))
    }
  }
}

function languageKey(value) {
  return value.toLowerCase().replaceAll('_', '-')
}

export function languageCommands(languages, locale) {
  const active = currentLanguage(languages)
  const current = languages.find(({ code }) => code === active)?.name
  const names = new Intl.DisplayNames(locale.replaceAll('_', '-'), { type: 'language' })
  const english = new Intl.DisplayNames('en', { type: 'language' })
  const items = languages
    .filter(({ code }) => code !== active)
    .map(({ code, name, other_codes = [] }) => {
      const tag = code.replaceAll('_', '-')
      const localized = names.of(tag)
      const native = new Intl.DisplayNames(tag, { type: 'language' }).of(tag)
      const aliases = [name, localized, native, english.of(tag), tag, ...other_codes]
      if (locale.startsWith('zh')) aliases.push(localized.replace(/[语語]$/, '文'))
      return {
        kind: 'command',
        id: 'language-' + code,
        title: name,
        path: localized === name ? code : localized + ' · ' + code,
        icon: 'language-globe',
        aliases: aliases.map(languageKey),
        run: () => switchLanguage(code)
      }
    })
  return { current, items }
}

function matchingLanguages(items, query) {
  if (!query) return items
  const exact = items.filter(({ aliases }) => aliases.includes(query))
  if (exact.length) return exact
  return items.filter(({ aliases }) => aliases.some((alias) => alias.includes(query)))
}

export function organizationCommands(orgs) {
  return orderedOrgs(orgs).map((org) => ({
    kind: 'organization',
    id: org.id,
    title: org.name,
    icon: org.icon || orgIcon(org)
  }))
}

export function searchCommands(
  store,
  t,
  { organizationEnabled, switchableViews, switchableOrgs, languages, keyword }
) {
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
  if (languages.items.length) {
    commands.push({
      kind: 'command-picker',
      id: 'switch-language',
      name: 'switch language',
      title: t('GlobalSearch.SwitchLanguage'),
      path: languages.current || t('Language'),
      icon: 'language-globe',
      query: searchPrefixes.command + ' ' + t('GlobalSearch.SwitchLanguage') + ':'
    })
  }
  if (switchableOrgs.length) {
    commands.push({
      kind: 'command-picker',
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
  if (!keyword) return commands
  const matches = filterSearchRoutes(commands, keyword, Infinity)
  if (/^[a-z]$/i.test(keyword)) return matches
  const query = languageKey(keyword)
  const direct = matchingLanguages(languages.items, query).map((item) => ({
    ...item,
    path: t('GlobalSearch.SwitchLanguage') + ' · ' + item.path
  }))
  // Exact codes such as "en" take priority over incidental matches like "open".
  return direct[0]?.aliases.includes(query) ? direct.concat(matches) : matches.concat(direct)
}
