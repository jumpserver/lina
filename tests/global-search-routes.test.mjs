import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

async function importHelper(path) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8')
  return import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
}

const { collectSearchRoutes, filterSearchRoutes, MAX_ROUTE_SUGGESTIONS } = await importHelper(
  '../src/layout/components/NavHeader/searchRoutes.js'
)
const { searchGroups } = await importHelper('../src/layout/components/NavHeader/searchGroups.js')
const { matchSettings } = await importHelper('../src/views/settings/search/match.js')

const searchSource = await readFile(
  new URL('../src/layout/components/NavHeader/Search.vue', import.meta.url),
  'utf8'
)
const scriptSource = searchSource.match(/<script>\n([\s\S]*?)<\/script>/)?.[1]
assert.ok(scriptSource)

const component = new Function(
  'Icon',
  'ObjectLocalStorage',
  'SegmentedControl',
  'SettingsSearch',
  'searchGroups',
  '_',
  'canUseSearchShortcut',
  'isVisible',
  'mapGetters',
  'collectSearchRoutes',
  'filterSearchRoutes',
  'MAX_ROUTE_SUGGESTIONS',
  scriptSource.replace(/^import .*$/gm, '').replace('export default', 'return')
)(
  {},
  class {
    get() {}
    set() {}
  },
  {},
  {},
  searchGroups,
  { debounce: (fn) => fn, groupBy: () => ({}) },
  () => true,
  () => true,
  () => ({}),
  collectSearchRoutes,
  filterSearchRoutes,
  MAX_ROUTE_SUGGESTIONS
)

function makeRoutes() {
  return [
    {
      path: '/console',
      children: [
        {
          path: '/console/users',
          children: [
            {
              path: 'users',
              children: [
                {
                  path: '',
                  name: 'UserList',
                  meta: {
                    fullPath: '/console/users/users',
                    title: 'User List',
                    action: 'list'
                  }
                },
                {
                  path: 'create',
                  name: 'UserCreate',
                  hidden: true,
                  meta: {
                    fullPath: '/console/users/users/create',
                    title: 'Create User',
                    action: 'create'
                  }
                },
                {
                  path: ':id',
                  name: 'UserDetail',
                  meta: {
                    fullPath: '/console/users/users/:id',
                    title: 'User Detail',
                    action: 'retrieve'
                  }
                }
              ]
            }
          ]
        },
        {
          path: '/console/assets',
          children: [
            {
              path: '',
              name: 'AssetList',
              meta: {
                fullPath: '/console/assets',
                title: 'Asset List',
                action: 'list'
              }
            }
          ]
        },
        {
          path: '/:pathMatch(.*)*',
          name: 'Fallback',
          meta: {
            fullPath: '/:pathMatch(.*)*',
            title: 'Fallback',
            action: 'list'
          }
        }
      ]
    }
  ]
}

test('collectSearchRoutes keeps leaf list pages and uses canonical paths', () => {
  assert.deepEqual(collectSearchRoutes(makeRoutes()), [
    { name: 'UserList', path: '/console/users/users', title: 'User List' },
    { name: 'AssetList', path: '/console/assets', title: 'Asset List' }
  ])
})

test('collectSearchRoutes joins relative paths and accepts empty-path leaves', () => {
  const routes = [
    {
      path: '/console',
      children: [
        { path: 'overview', name: 'Overview', meta: { title: 'Overview' } },
        {
          path: '/console/audit',
          children: [
            { path: '', name: 'AuditHome', meta: { title: 'Audit Home' } },
            { path: 'logs', name: 'AuditLogs', meta: { title: 'Audit Logs' } }
          ]
        }
      ]
    }
  ]

  assert.deepEqual(
    collectSearchRoutes(routes).map(({ name, path }) => [name, path]),
    [
      ['Overview', '/console/overview'],
      ['AuditHome', '/console/audit'],
      ['AuditLogs', '/console/audit/logs']
    ]
  )
})

test('collectSearchRoutes skips hidden subtrees', () => {
  const routes = [
    {
      path: '/console',
      children: [
        {
          path: 'hidden-parent',
          hidden: true,
          children: [{ path: 'list', name: 'HiddenList', meta: { title: 'Hidden List' } }]
        },
        {
          path: 'meta-hidden',
          meta: { hidden: true },
          children: [{ path: 'list', name: 'MetaHiddenList', meta: { title: 'Meta Hidden' } }]
        }
      ]
    }
  ]

  assert.deepEqual(collectSearchRoutes(routes), [])
})

test('collectSearchRoutes keeps routes whose hidden metadata is an evaluated function', () => {
  const routes = [
    {
      path: '/console',
      children: [
        {
          path: 'reports',
          name: 'Reports',
          meta: { hidden: () => false, title: 'Reports' }
        }
      ]
    }
  ]

  assert.deepEqual(collectSearchRoutes(routes), [
    { name: 'Reports', path: '/console/reports', title: 'Reports' }
  ])
})

test('collectSearchRoutes de-duplicates equal paths and prefers a titled entry', () => {
  const routes = [
    {
      path: '/console',
      children: [
        { path: 'list', name: 'List', meta: { fullPath: '/console/list' } },
        {
          path: 'list-alias',
          name: 'ListAlias',
          meta: { fullPath: '/console/list', title: 'List' }
        }
      ]
    }
  ]

  assert.deepEqual(collectSearchRoutes(routes), [
    { name: 'ListAlias', path: '/console/list', title: 'List' }
  ])
})

test('collectSearchRoutes skips container routes whose children were all filtered out', () => {
  const routes = [
    {
      path: '/console',
      children: [
        {
          path: '/console/users',
          name: 'Users',
          component: { routeViewShell: true },
          children: [],
          meta: {
            fullPath: '/console/users',
            title: 'Users',
            action: 'list',
            permissions: []
          }
        }
      ]
    }
  ]

  assert.deepEqual(collectSearchRoutes(routes), [])
})

test('collectSearchRoutes skips external links', () => {
  const routes = [
    {
      path: '/workbench/',
      children: [
        {
          path: 'https://example.com/luna/files',
          name: '',
          meta: {
            fullPath: '/workbench/https://example.com/luna/files',
            title: 'File Explorer',
            action: 'list',
            external: true
          }
        },
        {
          path: '/core/',
          name: 'CoreLink',
          meta: {
            fullPath: '/core/',
            title: 'Core Link',
            action: 'list',
            external: true
          }
        }
      ]
    }
  ]

  assert.deepEqual(collectSearchRoutes(routes), [])
})

test('filterSearchRoutes matches title, name, and path and applies the limit', () => {
  const routes = [
    { name: 'UserList', path: '/console/users/users', title: 'User List' },
    { name: 'AssetList', path: '/console/assets', title: 'Asset List' },
    { name: 'AuditLogs', path: '/audit/logs', title: 'Audit Logs' }
  ]

  assert.deepEqual(
    filterSearchRoutes(routes, 'user').map((route) => route.name),
    ['UserList']
  )
  assert.deepEqual(
    filterSearchRoutes(routes, 'CONSOLE').map((route) => route.name),
    ['UserList', 'AssetList']
  )
  assert.deepEqual(
    filterSearchRoutes(routes, 'AssetList').map((route) => route.name),
    ['AssetList']
  )
  assert.deepEqual(filterSearchRoutes(routes, '   '), [])
  assert.equal(filterSearchRoutes(routes, 'list', 1).length, 1)
})

test('Search.vue derives route suggestions from the route index and query', () => {
  const context = {
    routes: collectSearchRoutes(makeRoutes()),
    search: 'user',
    options: []
  }

  assert.deepEqual(component.computed.routeSuggestions.call(context), [
    { name: 'UserList', path: '/console/users/users', title: 'User List' }
  ])
})

test('Search.vue derives the route index from viewRoutes and uses route suggestions on Enter', () => {
  const viewRoutes = makeRoutes()
  const routes = component.computed.routes.call({ viewRoutes })

  assert.deepEqual(routes, collectSearchRoutes(viewRoutes))

  const navigated = []
  component.methods.onEnter.call(
    {
      resultGroups: searchGroups([], routes, [], {}, (key) => key),
      selectResult: component.methods.selectResult,
      handleSearch() {
        assert.fail('remote result should not be used')
      },
      navigateRoute(route) {
        navigated.push(route.path)
      }
    },
    { preventDefault() {} }
  )
  assert.deepEqual(navigated, ['/console/users/users'])
})

test('Search.vue clears the query and remote results', () => {
  const context = {
    search: 'user',
    resetRemoteResults: component.methods.resetRemoteResults,
    debouncedQuery: { cancel() {} },
    searchRequest: 0,
    options: [{ label: 'User', options: [] }]
  }

  component.methods.clearSearch.call(context)

  assert.equal(context.search, '')
  assert.deepEqual(context.options, [])
})

function searchContext(view, canSearchSettings = true, canSearchAll = true) {
  const context = {
    ...component.methods,
    currentViewRoute: { meta: { view } },
    canSearchSettings,
    canSearchAll,
    $t: (key) => key,
    $refs: {},
    $nextTick() {},
    debouncedQuery: { cancel() {} },
    searchRequest: 0,
    get defaultScope() {
      return component.computed.defaultScope.call(this)
    },
    get settingsScope() {
      return this.scope === 'settings'
    }
  }
  return context
}

test('closing clears search for every permission set and restores trigger focus', () => {
  for (const [view, settings, resources] of [
    ['console', false, true],
    ['console', true, true],
    ['settings', true, false]
  ]) {
    const context = searchContext(view, settings, resources)
    let focused = false
    context.$refs.trigger = {
      focus() {
        focused = true
      }
    }
    context.settings = { afterClose() {} }
    context.openPanel()
    context.search = 'LDAP'
    context.options = [{ label: 'User', options: [{ name: 'LDAP User' }] }]
    context.loading = true
    context.closePanel()
    context.afterClose()
    assert.ok(focused && context.focusRestored)
    assert.equal(context.loading, false)
    assert.deepEqual(context.options, [])
    assert.equal(context.searchRequest, 1)
    context.openPanel()
    assert.equal(context.search, '')
  }
})

test('header label and scope follow the workspace and permissions', () => {
  for (const [view, settings, resources, expected] of [
    ['console', true, true, 'all'],
    ['audit', true, true, 'all'],
    ['settings', true, true, 'settings'],
    ['console', false, true, 'all'],
    ['console', true, false, 'settings']
  ]) {
    const context = searchContext(view, settings, resources)
    context.openPanel()
    assert.equal(context.scope, expected)
    assert.equal(
      component.computed.triggerLabel.call(context),
      expected === 'settings' ? 'SettingsSearch.Title' : 'Search'
    )
  }
})

test('switching preserves the query and only the all scope queries resources', () => {
  const context = searchContext('settings')
  const calls = []
  context.searchQuery = (query) => calls.push(query)
  context.openPanel()
  context.search = 'LDAP'
  context.switchScope('all')
  context.switchScope('settings')
  assert.deepEqual(calls, ['LDAP'])
  assert.equal(context.search, 'LDAP')
  context.canSearchAll = false
  context.switchScope('all')
  assert.equal(context.scope, 'settings')
  assert.deepEqual(calls, ['LDAP'])
})

test('Ctrl+/ opens settings from the console only with permission', () => {
  for (const allowed of [false, true]) {
    const context = searchContext('console', allowed)
    context.handleKeyboardShortcut({ ctrlKey: true, key: '/', preventDefault() {} })
    assert.equal(!!context.isOpen, allowed)
    if (allowed) assert.equal(context.scope, 'settings')
  }
})

const resources = [{ label: 'Assets', options: [{ model: 'Asset', id: '1', name: 'LDAP' }] }]
const fields = Array.from({ length: 5 }, (_, i) => ({
  id: String(i),
  title: 'LDAP ' + i,
  type: 'field',
  variable: 'AUTH_LDAP_' + i,
  menu: { title: 'Auth', icon: 'nav-key' },
  path: ['System settings', 'Auth']
}))

test('all groups authorized settings after resources and menus, without duplicate pages', () => {
  const route = { title: 'LDAP', path: '/settings/auth' }
  const page = {
    ...fields[0],
    id: 'page',
    route: route.path,
    type: 'page',
    title: 'LDAP',
    variable: undefined
  }
  const matches = matchSettings([page, ...fields], 'LDAP')
  const groups = searchGroups(resources, [route], matches, {}, (key) => key)
  assert.deepEqual(
    groups.map((group) => group.kind),
    ['resource', 'route', 'settings']
  )
  assert.equal(groups[2].items.length, 3)
  assert.equal(
    groups[2].items.some((item) => item.source === page),
    false
  )
  assert.equal(matches.length, 6)
  assert.deepEqual(
    searchGroups(resources, [], [], {}, (key) => key).map((group) => group.kind),
    ['resource']
  )
})

test('exact variable searches prefer the setting for both rendering and Enter', () => {
  const matches = matchSettings(fields, 'auth_ldap_3')
  const context = searchContext('console')
  context.resultGroups = searchGroups(resources, [], matches, {}, (key) => key)
  assert.equal(context.resultGroups[0].kind, 'settings')
  const chosen = []
  context.settings = { choose: (entry, keyboard) => chosen.push([entry.id, keyboard]) }
  context.onEnter({ isComposing: true })
  assert.deepEqual(chosen, [])
  context.onEnter({ preventDefault() {} })
  assert.deepEqual(chosen, [['3', true]])
})

test('resource searches from settings use the previous organization without changing it', async () => {
  const context = searchContext('settings')
  const calls = []
  context.currentOrg = { is_system: true, id: 'system' }
  context.preOrg = { id: 'work' }
  context.$axios = {
    get: async (...args) => {
      calls.push(args)
      return []
    }
  }
  await context.searchQuery('A&B')
  assert.deepEqual(calls, [['/api/v1/search/?q=A%26B', { headers: { 'X-JMS-ORG': 'work' } }]])
  assert.equal(context.currentOrg.id, 'system')
})

test('revoking settings access hides settings menus even before the route list refreshes', () => {
  const viewRoutes = [
    ...makeRoutes(),
    {
      path: '/settings',
      meta: { view: 'settings' },
      children: [{ name: 'Basic', path: 'basic', meta: { title: 'Basic settings' } }]
    }
  ]
  const hasSettings = (canSearchSettings) =>
    component.computed.routes
      .call({ viewRoutes, canSearchSettings })
      .some((route) => route.name === 'Basic')
  assert.equal(hasSettings(true), true)
  assert.equal(hasSettings(false), false)
})

test('menu matches use localized breadcrumbs and rank exact page labels before paths', () => {
  const routes = collectSearchRoutes([
    {
      path: '/pam',
      meta: { title: 'PAM' },
      children: [
        {
          path: 'accounts',
          meta: { title: '账号管理' },
          children: [
            { path: 'events', meta: { title: '事件' } },
            { path: 'templates', meta: { title: '账号模板列表', menuTitle: '账号模板' } },
            { path: 'external', meta: { title: '账号模板', externalAction: true } }
          ]
        }
      ]
    }
  ])
  assert.equal(routes.length, 2)
  const visible = filterSearchRoutes(routes, 'pam 账号')
  const [group] = searchGroups([], visible, [], {}, (key) => key)
  assert.equal(group.items[0].title, '账号模板')
  assert.equal(group.items[0].path, 'PAM › 账号管理')
  assert.equal(group.items[0].source.path, '/pam/accounts/templates')
  assert.equal(filterSearchRoutes(routes, '账号模板列表')[0].path, '/pam/accounts/templates')
  assert.equal(filterSearchRoutes(routes, 'pam 不存在').length, 0)
  assert.equal(
    filterSearchRoutes([...routes, { title: '账号', path: '/accounts' }], '账号', 1)[0].path,
    '/accounts'
  )
})

test('missing settings index only lists authorized settings pages and never queries resources', () => {
  const context = {
    canSearchSettings: true,
    canSearchAll: true,
    settingsScope: true,
    settingsPagesOnly: true,
    viewRoutes: [
      ...makeRoutes(),
      {
        path: '/settings',
        meta: { view: 'settings' },
        children: [
          { path: 'basic', meta: { title: 'Basic' } },
          { path: 'hidden', hidden: true, meta: { title: 'Hidden' } }
        ]
      }
    ],
    search: '',
    resetRemoteResults() {},
    debouncedQuery() {
      assert.fail('settings query must stay local')
    }
  }
  context.routes = component.computed.routes.call(context)
  assert.deepEqual(
    component.computed.routeSuggestions.call(context).map((r) => r.path),
    ['/settings/basic']
  )
  context.search = 'basic'
  component.methods.queueSearch.call(context)
  context.canSearchSettings = false
  assert.deepEqual(component.computed.routes.call(context), [])
})

test('Down passes the fifth menu entry before moving to the next result group', () => {
  const pages = Array.from({ length: 7 }, (_, id) => ({ id: String(id), kind: 'route' }))
  const context = {
    $refs: {},
    routeSuggestions: pages,
    selectedResult: pages[4],
    showAllRoutes: false,
    get resultOptions() {
      return [
        ...(this.showAllRoutes ? pages : pages.slice(0, 5)),
        { kind: 'settings', id: 'field' }
      ]
    }
  }
  component.methods.moveSelection.call(context, { preventDefault() {} }, 1)
  assert.equal(context.selectedId, '5')
})
