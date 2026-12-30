import i18n from '@/i18n/i18n'
import store from '@/store'
import { toSentenceCase } from '@/utils/common/string'
import request from '@/utils/request'
import { SYSTEM_ORG_ID } from '@/utils/jms/org'
import { hasPermission } from '@/utils/jms/permission'
import { collectSearchRoutes } from '@/layout/components/NavHeader/searchRoutes'
import { virtualAppTabs } from '../menuTabs'
import { getAuthItems, groupAuthMethods } from '../Auth/const'
import { subscriptionCategories, subscriptionEvents } from '../Msg/Subscribe/events'
import {
  templateDescriptionKey,
  templateGroup,
  templateTitle,
  groupTemplates,
  USER_CREATED_TEMPLATE
} from '../Msg/MsgTemplate/templateState'
import { getSections } from './definitions'

const { t, te } = i18n.global

// Tab names are route query values. A category must be present in the server
// response, even if the controls are defined entirely on the client.
function pageTabs(name, categories, methods) {
  const { hasValidLicense: licensed, publicSettings, currentUserIsSuperAdmin } = store.getters
  const tabs = []
  function add(tab, title, category, allowed = true) {
    if (allowed && (!category || categories[category])) {
      tabs.push({ tab, title: title && t(title), category })
    }
  }
  switch (name) {
    case 'Basic':
      add('Basic', 'Basic', 'basic')
      break
    case 'Security':
      add('LoginSession', 'SecurityLoginSessionLayout.Title', 'security_session')
      add('Auth', 'AuthSecurity', 'security_auth')
      add('AuthLimit', 'AuthLimit', 'security_login_limit')
      add('Password', 'PasswordSecurity', 'security_password')
      add('Session', 'SessionSecurity', 'security_session')
      break
    case 'Msg':
      add('Email', 'EmailSettings.Title', 'email', hasPermission('settings.change_email'))
      add(
        'MsgTemplate',
        'MsgTemplate',
        'msg_template',
        licensed && hasPermission('settings.change_email')
      )
      add('SMS', 'SMSSettings.Title', 'sms', licensed && hasPermission('settings.change_sms'))
      add(
        'Subscribe',
        'MsgSubscribe',
        'subscribe',
        hasPermission('settings.change_systemmsgsubscription')
      )
      add(
        'Announcement',
        'AnnouncementSettings.Title',
        'announcement',
        hasPermission('settings.change_announcement')
      )
      add('Webhook', 'Webhooks.Webhook', null, hasPermission('notifications.view_webhook'))
      break
    case 'Auth':
      add('Basic', 'BasicSettings', 'auth')
      add('Integration', 'AuthIntegrations.Tab', 'auth')
      for (const service of methods) {
        if (service.enabled) {
          tabs.push({
            tab: service.name,
            title: service.title,
            category: service.category,
            service
          })
        }
      }
      break
    case 'ChatAISettings':
      add('Chat', 'ChatAIConfiguration', 'chat', hasPermission('settings.change_chatai'))
      add('MCP', 'AgentMCP', 'mcp', hasPermission('settings.change_auth'))
      break
    case 'Feature':
      add(
        'Ticket',
        'TicketSettings.Title',
        'ticket',
        licensed && hasPermission('settings.change_ticket')
      )
      add('Ops', 'JobCenter', 'ops', hasPermission('settings.change_ops'))
      add('Vault', 'AccountStorage', 'vault', licensed && hasPermission('settings.change_vault'))
      add('SSHCA', 'OpenBaoSSHCA', 'ssh_ca', hasPermission('settings.change_vault'))
      break
    case 'TerminalSetting':
      if (!categories.terminal) break
      add('Basic', 'Basic', 'terminal')
      add('LunaSetting', 'WebTerminal', 'luna')
      add('ReplaySignature', 'ReplaySigning.Title', null, hasPermission('settings.change_terminal'))
      add('TerminalList', 'Components', null, hasPermission('terminal.view_terminal'))
      add('Monitor', 'ComponentMonitor', null, licensed && hasPermission('terminal.view_status'))
      add('EndpointList', 'Endpoints', null, hasPermission('terminal.view_endpoint'))
      add('EndpointRuleList', 'EndpointRules', null, hasPermission('terminal.view_endpointrule'))
      add(
        'ComponentLog',
        'ComponentLogs.Title',
        null,
        !!publicSettings.LOKI_LOG_ENABLED && currentUserIsSuperAdmin
      )
      break
    case 'Storage':
      add('ReplayStorage', 'ObjectStorage', null, hasPermission('terminal.view_replaystorage'))
      add('CommandStorage', 'CommandStorage', null, hasPermission('terminal.view_commandstorage'))
      break
    case 'Applets':
      add('Applets', 'Applets', null, hasPermission('terminal.view_applet'))
      add('AppletHosts', 'AppletHosts', null, hasPermission('terminal.view_applethost'))
      break
    case 'VirtualApps':
      for (const { name, title } of virtualAppTabs({
        $t: t,
        $hasPerm: hasPermission,
        $store: store
      })) {
        const category = name === 'Basic' ? 'virtualapp' : null
        if (!category || categories[category]) tabs.push({ tab: name, title, category })
      }
      break
    case 'TaskList':
      add('TaskList', 'TaskList')
      add('Clean', 'Cleaning', 'clean', hasPermission('settings.change_clean'))
      break
    case 'License':
      add(null, '')
      break
    case 'Interface':
      add(null, '', 'interface', licensed)
      break
    case 'Tools':
      add(null, '', 'tool')
      break
    default:
      return null // Standalone management lists have no configuration fields.
  }
  return tabs
}

function description(...parts) {
  const strings = parts.filter((value) => typeof value === 'string' && value)
  const paragraphs = strings
    .flatMap((text) => text.split('\n'))
    .map((text) =>
      text
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    )
  return [...new Set(paragraphs)].filter(Boolean).join('\n')
}

function aliases(...names) {
  return names.flat().filter(Boolean)
}

function mfaAliases() {
  return ['MFA', t('OverviewMFA'), t('SettingsSearch.TwoStepVerification')]
}

function authCards(methods, add) {
  const groups = groupAuthMethods(methods)
  const grouped = groups.some((group) => group.items.length > 1)
  for (const { label, items } of groups) {
    if (!items.length) continue
    if (grouped) add('section', label, { card: items[0].authKey })
    for (const method of items) {
      add('card', method.enabled ? method.title : method.enableLabel, {
        card: method.authKey,
        service: method,
        variable: method.authKey,
        section: grouped ? label : '',
        description: method.description
      })
    }
  }
}

function templateCards(templates, add) {
  add('field', t('EmailSettings.General'), {
    variable: 'EMAIL_SUBJECT_PREFIX',
    aliases: [t('EmailSettings.SubjectPrefix')],
    description: t('EmailSettings.SubjectPrefixHelp')
  })
  if (!store.getters.currentUserIsSuperAdmin) return
  const cards = templates.map(({ template_name: card, label }) => ({
    card,
    category: templateGroup(card),
    title: templateTitle(card, label, t),
    description: t(templateDescriptionKey(card))
  }))
  cards.sort(
    (a, b) => Number(b.card === USER_CREATED_TEMPLATE) - Number(a.card === USER_CREATED_TEMPLATE)
  )
  for (const { label, items } of groupTemplates(cards, t)) {
    if (!items.length) continue
    add('section', label, { card: items[0].card })
    for (const { card, title, description } of items) {
      add('card', title, { card, section: label, description })
    }
  }
}

function subscriptions(add) {
  const events = Object.entries(subscriptionEvents(t))
  for (const [category, section] of Object.entries(subscriptionCategories(t))) {
    // Search uses static labels without loading the server-filtered subscription records.
    if (category === 'Webhook' && !store.getters.hasValidLicense) continue
    const group = events.filter(([, event]) => event.category === category)
    if (!group.length) continue
    add('section', section, { anchorField: group[0][0], section })
    for (const [variable, event] of group) {
      add('field', event.name, { variable, section, description: event.description })
    }
  }
}

function formEntries(groups, remote, add) {
  for (const [key, fields] of Object.entries(groups)) {
    const section = t(key)
    const visible = Object.entries(fields).filter(
      ([variable, meta]) => remote[variable] || meta?.local
    )
    if (!visible.length) continue
    // A provider section is conditional only when all of its fields are.
    const condition = visible[0][1]?.condition
    const help =
      key === 'PersonalSecurity.Web' || key === 'PersonalSecurity.Client'
        ? key.replace('PersonalSecurity.', 'SecurityLoginSessionLayout.') + 'Help'
        : key + 'Help'
    add('section', section, {
      section,
      anchorField: visible[0][0],
      condition:
        condition && visible.every(([, meta]) => meta?.condition === condition)
          ? condition
          : undefined,
      aliases: key === 'SecurityAuthLayout.MFA' ? mfaAliases() : [],
      description: te(help) ? t(help) : ''
    })
    for (const [variable, meta = {}] of visible) {
      const field = remote[variable]
      // Some controls represent several settings, e.g. EMAIL_USE_SSL and EMAIL_USE_TLS.
      const variableAliases = (meta.aliases || []).filter((alias) => remote[alias])
      const related = variableAliases.map((alias) => remote[alias])
      const title = meta.label || field?.label
      if (!title) continue
      add('field', title, {
        variable,
        variableAliases,
        section,
        aliases: aliases(
          meta.aliases,
          related.map((source) => source.label),
          field?.label !== title && field?.label,
          variable.includes('MFA') && mfaAliases(),
          variable === 'SECURITY_LOGIN_IP_WHITE_LIST' && t('AccessIP')
        ),
        description: description(
          meta.helpText,
          meta.helpDetails,
          meta.el?.description,
          field?.help_text,
          ...related.map((source) => source.help_text)
        ),
        condition: meta.condition
      })
    }
  }
}

async function tabEntries(page, item, data, methods) {
  const { tab, title, category } = item
  const parent = [t('Settings'), page.menu.title]
  const entries = []
  function add(type, name, info = {}) {
    // A form can reuse its tab heading for its first section.
    if (type === 'section' && name === title && !info.aliases?.length && !info.description) return
    const path = [...parent]
    if (title && type !== 'tab' && path.at(-1) !== title) path.push(title)
    if (info.section && type !== 'section' && path.at(-1) !== info.section) path.push(info.section)
    const key = info.card || info.variable || info.anchorField || ''
    const id = [page.path, tab, type, key].join(':')
    entries.push({
      id,
      title: name,
      type,
      path,
      route: page.path,
      menu: page.menu,
      tab,
      service: item.service,
      ...info
    })
  }
  if (tab && title !== page.menu.title) {
    add('tab', title, { aliases: tab === 'Auth' ? mfaAliases() : [] })
  }
  if (page.name === 'License') add('field', t('ImportLicense'), { variable: 'ImportLicense' })
  else if (tab === 'Integration') authCards(methods, add)
  else if (tab === 'MsgTemplate') templateCards(data.templates, add)
  else if (tab === 'Subscribe') subscriptions(add)
  else if (category) {
    const remote = data.categories[category]
    formEntries(await getSections(item, remote), remote, add)
  }
  return entries
}

export async function loadSettingsIndex() {
  // Search from any workspace without changing the organization of other requests.
  const view = store.getters.viewRoutes.find((route) => route.meta?.view === 'settings')
  if (!view || !hasPermission(view.meta.permissions)) return []
  const data = await request.get('/api/v1/settings/setting/search/', {
    headers: { 'X-JMS-ORG': SYSTEM_ORG_ID },
    disableFlashErrorMsg: true
  })
  if (!data?.categories || !Array.isArray(data.templates)) {
    throw new Error('Invalid settings metadata')
  }
  // The organization or permissions may have changed while the request was in flight.
  if (!store.getters.viewRoutes.includes(view) || !hasPermission(view.meta.permissions)) return []
  const { publicSettings, hasValidLicense } = store.getters
  const allowed = (route) =>
    !route.hidden &&
    !route.meta?.externalAction &&
    (!route.meta?.licenseRequired || hasValidLicense) &&
    hasPermission(route.meta?.permissions)
  const menus = new Map()
  const routes = view.children.filter(allowed).map((route) => {
    const children = route.children?.filter(allowed)
    // Like SidebarItem, a list page can inherit its icon from its parent route.
    for (const { name, meta } of children || [route]) {
      menus.set(name, {
        title: toSentenceCase(meta?.menuTitle || meta?.title),
        icon: meta?.icon || route.meta?.icon || 'nav-setting'
      })
    }
    return { ...route, children }
  })
  const pages = collectSearchRoutes(routes, view.path).map((page) => ({
    ...page,
    menu: menus.get(page.name)
  }))
  // The API returns a switch for each accessible integration, and a separate
  // form category only when that particular method is enabled.
  const methods = getAuthItems()
    .filter((item) => data.categories.auth?.[item.authKey])
    .map((item) => {
      const category = item.name === 'LdapHA' ? 'ldap_ha' : item.name.toLowerCase()
      return {
        ...item,
        category,
        enabled: !!data.categories[category],
        aliases: aliases(
          item.name,
          item.title,
          data.categories.auth[item.authKey].label,
          item.enableLabel
        )
      }
    })
  const results = await Promise.all(
    pages.map(async (page) => {
      if (page.name === 'License' && publicSettings.JDMC_ENABLED) return []
      const tabs = pageTabs(page.name, data.categories, methods)
      if (tabs && !tabs.length) return []
      const entry = {
        id: page.path,
        type: 'page',
        title: page.title,
        menu: page.menu,
        route: page.path,
        path: [t('Settings')]
      }
      if (!tabs) return [entry]
      // A same-name tab shares the menu result. Keep its explicit destination.
      const sameName = tabs.find((item) => item.title === page.menu.title)
      if (sameName) entry.tab = sameName.tab
      const groups = await Promise.all(tabs.map((tab) => tabEntries(page, tab, data, methods)))
      return [entry, ...groups.flat()]
    })
  )
  return results.flat()
}
