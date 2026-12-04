import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

const helperSource = await readFile(
  new URL('../src/layout/components/NavHeader/searchRoutes.js', import.meta.url),
  'utf8'
)
const { collectSearchRoutes, filterSearchRoutes } = await import(
  `data:text/javascript;base64,${Buffer.from(helperSource).toString('base64')}`
)

const searchSource = await readFile(
  new URL('../src/layout/components/NavHeader/Search.vue', import.meta.url),
  'utf8'
)
const scriptSource = searchSource.match(/<script>\n([\s\S]*?)<\/script>/)?.[1]
assert.ok(scriptSource)

const component = new Function(
  'Icon',
  'ObjectLocalStorage',
  'SearchIcon',
  '_',
  'markRaw',
  'mapGetters',
  'collectSearchRoutes',
  'filterSearchRoutes',
  scriptSource.replace(/^import .*$/gm, '').replace('export default', 'return')
)(
  {},
  class {
    get() {}
    set() {}
  },
  {},
  { debounce: (fn) => fn },
  (value) => value,
  () => ({}),
  collectSearchRoutes,
  filterSearchRoutes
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
  component.methods.onEnter.call({
    options: [],
    routeSuggestions: [{ path: '/console/users/users' }],
    handleSearch() {
      assert.fail('remote result should not be used')
    },
    navigateRoute(route) {
      navigated.push(route.path)
    }
  })
  assert.deepEqual(navigated, ['/console/users/users'])
})

test('Search.vue clears the query and remote results', () => {
  const context = {
    search: 'user',
    options: [{ label: 'User', options: [] }]
  }

  component.methods.clearSearch.call(context)

  assert.equal(context.search, '')
  assert.deepEqual(context.options, [])
})
