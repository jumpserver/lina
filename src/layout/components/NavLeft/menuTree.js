import { withoutDrawerQuery } from '@/components/Drawer/route'
import { toSentenceCase } from '@/utils/common/string'
import { isExternal } from '@/utils/secure'
import { tabIcon } from '../TabPage/tabIcons'
import { tabPlacement } from '../TabPage/tabPlacement'
import { pageTabs } from './menuTabs'

function visible(route) {
  return !(typeof route.hidden === 'function' ? route.hidden() : route.hidden)
}

function menuPath(route) {
  if (isExternal(route.path)) return route.path
  return (route.meta.fullPath || route.path).replace(/\/+$/, '')
}

function label(route) {
  return toSentenceCase(route.meta.menuTitle || route.meta.title || '')
}

// Only real siblings of the current page are switch targets. Static groups
// organize unrelated first-level pages and do not make them tabs.
function pageHeading(items, selected, parent) {
  for (const item of items) {
    if (item === selected) {
      const alternatives =
        parent && !parent.group
          ? items.filter(
              (page) =>
                page !== selected && !page.children && !page.disabled && !isExternal(page.path)
            )
          : []
      return { index: item.index, icon: item.icon, parents: [], alternatives }
    }
    if (!item.children) continue
    const heading = pageHeading(item.children, selected, item)
    if (!heading) continue
    if (!item.group && item.title) heading.parents.unshift(item.title)
    return heading
  }
}

// Both the sidebar and title switcher keep filters only on the same page.
export function menuLocation({ path, tab, queryKey, rememberedTab }, route, getTabs) {
  if (!tab) return rememberedTab ? { path, query: { tab: rememberedTab } } : path
  const samePage = route.path.replace(/\/+$/, '') === path
  const query = samePage ? withoutDrawerQuery(route.query) : {}
  if (samePage) {
    const keys = getTabs(path)?.clearQueryKeys || []
    for (const key of keys) delete query[key]
    if (queryKey === 'theme') delete query.section
  }
  query[queryKey] = tab
  return { path, query, hash: samePage ? route.hash : '' }
}

// Keep indexes independent of the current filters, organization and drawer parameters.
function tabLinks(page, tabs, view, queryKey, flat = false) {
  return tabs.map(({ name, title, icon, logo, disabled, hasHelp }, index) => {
    const usePageIcon = view === 'settings' && index === 0 && toSentenceCase(title) === page.title
    return {
      index: page.path + '?' + queryKey + '=' + name,
      path: page.path,
      parentTitle: flat ? undefined : page.title,
      queryKey,
      tab: name,
      title: toSentenceCase(title),
      icon: usePageIcon ? page.icon : icon || tabIcon(name),
      logo: usePageIcon ? undefined : logo,
      hasHelp,
      disabled
    }
  })
}

function activeTab(links, requested) {
  const name = String(requested).toLowerCase()
  return (
    links.find((link) => !link.disabled && link.tab.toLowerCase() === name) ||
    links.find((link) => !link.disabled)
  )
}

export function sidebarMenu(vm, getTabs) {
  const { currentViewRoute, navigationLayout } = vm.$store.getters
  const route = vm.$route
  const currentPath = route.path.replace(/\/+$/, '')
  const basePath =
    route.meta.hidden && route.params.id
      ? currentPath.replace('/' + route.params.id, '')
      : currentPath
  const parentPath = (route.meta.activeMenu || basePath).replace(/\/+$/, '')
  const view = currentViewRoute.meta?.view
  let selected

  function pageItem(record, parent) {
    const path = menuPath(record)
    const page = {
      index: path,
      path,
      title: label(record) || label(parent),
      icon: record.meta.icon || parent.meta.icon || 'nav-shapes'
    }
    const current = path === currentPath
    const state = getTabs(path)
    const placement = tabPlacement(navigationLayout, record.meta)
    if (placement === 'top') {
      // Keep the sidebar at the page level and remember only accepted selections.
      if (current) selected = page
      if (state?.rememberTab) page.rememberedTab = state.active
      return page
    }
    const queryKey = record.name === 'AuditReportCenter' ? 'theme' : 'tab'
    const tabs = current && state ? state.tabs : pageTabs(record.name, vm)
    // Cloud sync and task monitor are opened from a list. Keep their navigation
    // under that list only while the contextual page is actually open.
    const contextual = path === parentPath && route.meta.sidebarTabIcon && getTabs(currentPath)
    if (tabs.length < 2 && !contextual) {
      if (path === parentPath) selected = page
      return page
    }

    const flat = placement === 'flat'
    const children = tabLinks(page, tabs, view, queryKey, flat)
    if (path === parentPath) {
      // The mounted page resolves redirects, invalid tabs and legacy report sections.
      const requested = current
        ? state?.active || route.query[queryKey]
        : route.meta.activeMenuTab || state?.active
      selected = activeTab(children, requested)
    }
    if (contextual) {
      const entry = {
        index: currentPath,
        path: currentPath,
        title: label(route),
        icon: route.meta.sidebarTabIcon
      }
      if (contextual.tabs.length > 1) {
        entry.children = tabLinks(entry, contextual.tabs, view, 'tab')
        selected = activeTab(entry.children, contextual.active)
      } else {
        selected = entry
      }
      children.push(entry)
    }
    return flat ? children : { ...page, children }
  }

  function build(item) {
    if (!visible(item)) return null
    if (!item.children) return pageItem(item, item)
    const children = item.children.filter(visible)
    // CRUD shells normally have one visible list, sometimes a hidden default redirect.
    if (!children.length) {
      const target = item.children.find(
        (child) => child.path === '' && child.name === item.redirect?.name
      )
      return target ? pageItem(target, item) : null
    }
    if (!item.alwaysShow && children.length === 1 && !children[0].children) {
      return pageItem(children[0], item)
    }
    const entries = children.flatMap(build).filter(Boolean)
    if (!entries.length) return null
    const group = item.meta.level === 2
    return {
      index: menuPath(item),
      title: group ? label(item).toUpperCase() : label(item),
      icon: item.meta.icon || 'nav-shapes',
      group,
      children: entries
    }
  }

  const items = (currentViewRoute.children || []).flatMap(build).filter(Boolean)
  if (tabPlacement(navigationLayout, route.meta) === 'top') {
    // Cloud sync and task monitor only have an entry while their page is open.
    const page = route.meta.sidebarTabIcon
      ? { path: currentPath, title: label(route), icon: route.meta.sidebarTabIcon }
      : selected
    let heading = null
    if (page) {
      const state = getTabs(currentPath)
      const tabs = state?.tabs || pageTabs(route.name, vm)
      if (tabs.length > 1) {
        const queryKey = route.name === 'AuditReportCenter' ? 'theme' : 'tab'
        const links = tabLinks(page, tabs, view, queryKey)
        const active = activeTab(links, state?.active || route.query[queryKey])
        if (active) heading = { title: page.title, tabs: links, active: active.tab }
      }
    }
    return { items, active: parentPath, heading }
  }
  // Hidden forms may highlight a list while retaining their own page heading.
  const heading = selected?.path === currentPath ? pageHeading(items, selected) : null
  return { items, active: selected?.index || parentPath, heading }
}
