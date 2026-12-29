import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createMemoryHistory, createRouter } from 'vue-router'
import * as Vue from 'vue'
import { compile } from '@vue/compiler-dom'
import { parse } from '@vue/compiler-sfc'
import { ElMenu, ElMenuItem, ElScrollbar, ElSegmented, ID_INJECTION_KEY } from 'element-plus'
import { renderToString } from '@vue/server-renderer'
import * as opsWorkspace from '../src/utils/jms/opsWorkspace.js'
import * as jobSections from '../src/views/ops/Job/sections.js'
import * as quickTargets from '../src/views/ops/QuickRun/targets.js'

const stub = { render: () => null }

// The job console routes, with stub pages (route components are never rendered here).
const source = await readFile(new URL('../src/router/jobs/index.js', import.meta.url), 'utf8')
const perms = { isTeam: false, quickRun: true }
const store = {
  getters: {
    publicSettings: { SECURITY_COMMAND_EXECUTION: true },
    workbenchOrgs: [{ id: 'o1' }],
    'opsWorkspace/perms': perms
  }
}
const jobConsole = new Function(
  'defineAsyncComponent',
  'markRaw',
  'Layout',
  'i18n',
  'empty',
  'store',
  'workspacePath',
  'getFirstAccessibleChildPath',
  source
    .replace(/^import[\s\S]*?from ['"][^'"]+['"]\s*$/gm, '')
    .replace(/\(\) => import\([^)]*\)/g, '() => Promise.resolve({ render: () => null })')
    .replace('export default', 'return')
)(
  (loader) => loader,
  (value) => value,
  stub,
  { t: (key) => key },
  stub,
  store,
  opsWorkspace.workspacePath,
  () => ''
)

// The former job center of the workbench only redirects (see router/workbench).
const legacy = {
  path: '/workbench/ops/:rest(.*)*',
  redirect: opsWorkspace.legacyJobCenterLocation
}

const TEAM = '6f2b7c1e-0d4a-4e57-9a3b-2c1d0e9f8a7b'
const EXECUTION = '0b9a8c7d-6e5f-4a3b-8c2d-1e0f9a8b7c6d'

async function setup(start = '/jobs/overview') {
  const router = createRouter({ history: createMemoryHistory(), routes: [jobConsole, legacy] })
  await router.push(start)
  return router
}

function findRoute(routes, name) {
  for (const route of routes) {
    if (route.name === name) return route
    const found = route.children && findRoute(route.children, name)
    if (found) return found
  }
  return null
}

test('notification links name their workspace in the query', async () => {
  // The shape the backend builds: /jobs/executions/<id>?workspace=<id>&oid=<org>
  const router = await setup(`/jobs/executions/${EXECUTION}?workspace=${TEAM}&oid=org-2`)
  const route = router.currentRoute.value
  assert.equal(route.name, 'ExecutionDetail')
  assert.deepEqual(route.params, { id: EXECUTION })
  const linked = opsWorkspace.workspaceFromLocation(route)
  assert.equal(linked.ref, TEAM)
  // `oid` stays: requests use it and startup switches to that organization.
  assert.deepEqual(linked.location.query, { oid: 'org-2' })
  assert.equal(router.resolve(linked.location).fullPath, `/jobs/executions/${EXECUTION}?oid=org-2`)
})

test('scoped aliases retain route permissions, ids and nested resource tabs', async () => {
  const router = await setup()
  for (const [suffix, name] of [
    ['jobs', 'JobManagement'], ['jobs/create', 'JobCreate'], ['jobs/j1', 'JobDetail'],
    ['executions', 'Execution'], ['executions/e1', 'ExecutionDetail'],
    ['resources', 'ScriptList'], ['schedules', 'WorkspaceSchedules'],
    ['quick-job', 'QuickAdhoc'], ['settings', 'OpsWorkspaceSettings']
  ]) {
    const route = router.resolve('/jobs/w/prod-ops/' + suffix)
    assert.equal(route.name, name)
    assert.equal(route.params.workspaceSlug, 'prod-ops')
    assert.ok(route.meta.sectionNav)
    const flat = router.resolve(opsWorkspace.workspaceBasePath(route.path))
    assert.deepEqual(route.meta.permissions, flat.meta.permissions)
    assert.equal(route.params.id, flat.params.id)
  }
  await router.push('/jobs/w/personal/projects?oid=o1#filter')
  assert.equal(router.currentRoute.value.fullPath, '/jobs/w/personal/resources?oid=o1&tab=projects#filter')
})

test('old flat paths still resolve before workspace canonicalization', async () => {
  const router = await setup('/jobs/job-templates')
  for (const [name, path] of [
    ['JobDetail', '/jobs/job-templates/j1'],
    ['JobUpdate', '/jobs/job-templates/j1/update'],
    ['AdhocDetail', '/jobs/scripts/j1'],
    ['AdhocUpdate', '/jobs/scripts/j1/update'],
    ['PlaybookDetail', '/jobs/projects/j1'],
    ['PlaybookUpdate', '/jobs/projects/j1/update'],
    ['ExecutionDetail', '/jobs/executions/j1']
  ]) {
    assert.equal(router.resolve({ name, params: { id: 'j1' } }).path, path, name)
  }
  assert.equal(router.resolve({ name: 'OpsWorkspacePool' }).path, '/jobs/pool')
  assert.equal(router.resolve({ name: 'OpsLibrary' }).path, '/jobs/library')
  assert.equal(router.resolve({ name: 'OpsAssetApprovals' }).path, '/jobs/approvals')
  await router.push({ name: 'AdhocDetail', params: { id: 'c1' } })
  assert.equal(router.currentRoute.value.meta.activeMenu, '/jobs/scripts')
  await router.push({ name: 'PlaybookDetail', params: { id: 'p1' } })
  assert.equal(router.currentRoute.value.meta.activeMenu, '/jobs/scripts')
  assert.equal(router.resolve({ name: 'ScriptList' }).path, '/jobs/scripts')
  assert.equal(router.resolve({ name: 'ProjectList' }).path, '/jobs/projects')
  assert.equal(router.resolve({ name: 'JobManagement' }).path, '/jobs/job-templates')
})

test('former job center URLs open in the job console', async () => {
  for (const [from, to] of [
    ['/workbench/ops', '/jobs/overview'],
    ['/workbench/ops?tab=library', '/jobs/library'],
    ['/workbench/ops?tab=approvals&oid=o1', '/jobs/settings?oid=o1&tab=approvals'],
    ['/workbench/ops/library', '/jobs/library'],
    ['/workbench/ops/approvals', '/jobs/settings?tab=approvals'],
    [`/workbench/ops/w/${TEAM}`, `/jobs/job-templates?workspace=${TEAM}`],
    [
      `/workbench/ops/w/${TEAM}/executions/${EXECUTION}?oid=o1`,
      `/jobs/executions/${EXECUTION}?oid=o1&workspace=${TEAM}`
    ],
    ['/workbench/ops/w/personal/job/j1', '/jobs/job-templates/j1?workspace=personal'],
    ['/workbench/ops/job/j1', '/jobs/job-templates/j1?workspace=personal'],
    ['/workbench/ops/command/c1/update', '/jobs/scripts/c1/update?workspace=personal'],
    ['/workbench/ops/templates?tab=Playbook', '/jobs/scripts?workspace=personal&tab=projects'],
    ['/workbench/ops/templates', '/jobs/scripts?workspace=personal'],
    ['/workbench/ops/adhoc', '/jobs/quick-job?workspace=personal'],
    ['/workbench/ops/workspace', '/jobs/settings?workspace=personal']
  ]) {
    const router = await setup(from)
    assert.equal(router.currentRoute.value.fullPath, to, from)
  }
})

test('workspace links resolve before the guard loads the selected team', async () => {
  perms.isTeam = false
  for (const [from, to] of [
    ['/jobs/collaboration', '/jobs/library'],
    ['/jobs/space', '/jobs/settings'],
    ['/jobs/members', '/jobs/settings?tab=members'],
    [`/jobs/members?workspace=${TEAM}`, `/jobs/settings?workspace=${TEAM}&tab=members`],
    [`/jobs/pool?workspace=${TEAM}`, `/jobs/settings?workspace=${TEAM}&tab=pool`],
    ['/jobs/settings?tab=pending', '/jobs/settings?tab=approvals&approvalScope=current'],
    ['/jobs/approvals?oid=o1', '/jobs/settings?oid=o1&tab=approvals'],
    ['/jobs/approvals?tab=pending', '/jobs/settings?tab=approvals'],
    ['/jobs/approvals?tab=approved', '/jobs/settings?approvalStatus=approved&tab=approvals'],
    ['/jobs/approvals?tab=rejected#list', '/jobs/settings?approvalStatus=rejected&tab=approvals#list'],
    ['/jobs/approvals?tab=rules', '/jobs/settings?tab=rules']
  ]) {
    const router = await setup(from)
    assert.equal(router.currentRoute.value.fullPath, to, from)
  }
})

test('merged pages open as tabs', async () => {
  for (const [from, to] of [
    ['/jobs/projects?workspace=w1#top', '/jobs/scripts?workspace=w1&tab=projects#top'],
    ['/jobs/file-transfer?oid=o1', '/jobs/quick-job?oid=o1&tab=file'],
    ['/jobs/variables?workspace=w1', '/jobs/inventories?workspace=w1&tab=variable-sets'],
    ['/jobs/variables?tab=credentials#top', '/jobs/inventories?tab=credentials#top'],
    ['/jobs/variable-sets', '/jobs/inventories?tab=variable-sets'],
    ['/jobs/credentials', '/jobs/inventories?tab=credentials'],
    ['/jobs/team-workspaces', '/jobs/workspaces?tab=team'],
    ['/jobs/auto-approval-rules', '/jobs/settings?tab=rules'],
    ['/jobs/asset-requests', '/jobs/settings?tab=approvals']
  ]) {
    const router = await setup(from)
    assert.equal(router.currentRoute.value.fullPath, to, from)
  }
  const router = await setup('/jobs/overview')
  // Forms return to the list by name, which opens its tab.
  await router.push({ name: 'CredentialList' })
  assert.equal(router.currentRoute.value.fullPath, '/jobs/inventories?tab=credentials')
  await router.push({ name: 'TeamWorkspaceDetail', params: { id: 'w1' } })
  assert.equal(router.currentRoute.value.path, '/jobs/team-workspaces/w1')
  await router.push({ name: 'WorkspaceAutoApprovalRuleUpdate', params: { id: 'r1' } })
  assert.equal(router.currentRoute.value.meta.activeMenu, '/jobs/settings')
  await router.push({ name: 'InventoryUpdate', params: { id: 'inv' } })
  assert.equal(router.currentRoute.value.path, '/jobs/inventories/inv/update')
  assert.deepEqual(router.currentRoute.value.meta.permissions, ['ops.change_inventory'])
  await router.push({ name: 'CredentialDetail', params: { id: 'c1' } })
  assert.equal(router.currentRoute.value.meta.activeMenu, '/jobs/inventories')
})

test('job collections aggregate without inheriting the selected team', async () => {
  const router = await setup('/jobs/')
  assert.equal(router.currentRoute.value.name,'JobConsoleOverview')
  for (const name of ['JobConsoleOverview','FavoriteJobs','RecentJobs','AllExecutions','ScheduledJobs']) {
    const route = router.resolve({name})
    assert.equal(route.meta.joined, true)
    assert.equal(opsWorkspace.workspaceHeaderForRoute(route, TEAM), '')
    assert.ok(!route.meta.sectionNav)
  }
  for (const name of ['JobManagement','Execution','WorkspaceSchedules','ScriptList','InventoryList','OpsWorkspaceSettings','QuickAdhoc']) {
    const route = router.resolve({name})
    assert.ok(route.meta.sectionNav,name)
    assert.equal(opsWorkspace.workspaceHeaderForRoute(route,TEAM),TEAM)
  }
  assert.equal(router.hasRoute('AllJobs'), false)
  await router.push('/jobs/all?workspace='+TEAM)
  assert.equal(router.currentRoute.value.name,'JobConsoleOverview')
  assert.equal(router.currentRoute.value.query.workspace,TEAM)
})

async function menuComponent(path, dependencies = {}) {
  const source = await readFile(new URL('../src/' + path + '.vue', import.meta.url), 'utf8')
  const { descriptor } = parse(source)
  const script = descriptor.script?.content
    .replace(/^import[\s\S]*?from ['"][^'"]+['"]\s*$/gm, '')
    .replace('export default', 'return')
  const component = script
    ? new Function(...Object.keys(dependencies), script)(...Object.values(dependencies))
    : {}
  const { code } = compile(descriptor.template.content, { mode: 'function', prefixIdentifiers: true })
  return { ...component, render: new Function('Vue', code)(Vue) }
}

async function workspaceSidebar(spaces = [], currentRef = 'personal') {
  const nav = 'layout/components/NavLeft/'
  const SidebarMenu = await menuComponent(nav + 'SidebarMenu')
  const SidebarMenuLink = await menuComponent(nav + 'SidebarMenuLink', {
    AppLink: await menuComponent(nav + 'Link', { isExternal: () => false }),
    Item: await menuComponent(nav + 'Item')
  })
  return menuComponent('views/ops/Workspace/WorkspaceSidebar', {
    SidebarMenu, SidebarMenuLink, WorkspaceFormDialog: stub,
    TreeChevron: await menuComponent('components/Tree/TreeChevron'),
    mapGetters: () => ({ workspaces: () => spaces, current: () => null, currentRef: () => currentRef }),
    ...opsWorkspace
  })
}

test('the workspace sidebar opens settings directly and preserves organization', async () => {
  const router = await setup('/jobs/overview?oid=org-2')
  const sidebar = await workspaceSidebar()
  const vm = { $router: router, $route: router.currentRoute.value, $store: store }
  const space = { id: TEAM, type: 'team', slug: 'devops', org_id: 'org-2' }
  const location = sidebar.methods.location.call(vm, space, 'OpsWorkspaceSettings')
  assert.deepEqual(location.query, { oid: 'org-2' })
  assert.equal(router.resolve(location).path, '/jobs/w/devops/settings')
  assert.deepEqual(sidebar.computed.links.call(vm).map(link => link.name), [
    'JobConsoleOverview', 'FavoriteJobs', 'RecentJobs', 'OpsLibrary'
  ])
})

async function renderSidebar(router, spaces, currentRef, isCollapse = false) {
  const app = Vue.createSSRApp(await workspaceSidebar(spaces, currentRef), { isCollapse })
  app.component('ElMenu', ElMenu)
  app.component('ElMenuItem', ElMenuItem)
  app.component('ElScrollbar', ElScrollbar)
  app.component('ElTooltip', { inheritAttrs: false, render() { return this.$slots.default() } })
  app.use(router)
  app.component('SvgIcon', stub)
  app.component('ElIcon', stub)
  app.component('Plus', stub)
  Object.assign(app.config.globalProperties, {
    $hideButtonTooltips: false, $t: key => key, $hasPerm: () => false, $store: { getters: {}, dispatch() {} }
  })
  return renderToString(app)
}

test('workspace rows show names and link separately to jobs and settings below the fixed navigation', async () => {
  const router = await setup('/jobs/overview')
  const spaces = Array.from({ length: 50 }, (_, i) => ({
    id: TEAM.slice(0, -2) + String(i).padStart(2, '0'), type: 'team', slug: 'ops-' + i, name: '运维团队 ' + i
  }))
  const html = await renderSidebar(router, spaces)
  assert.match(html, /el-menu[^"]*left-menu/)
  assert.match(html, /el-menu-item is-active[^>]*>.*?Overview/)
  assert.equal(html.match(/el-menu-item is-active/g)?.length, 1)
  const list = html.indexOf('workspace-list')
  assert.ok(list > 0)
  assert.match(html, /aria-expanded="true" aria-controls="jobs-workspaces"/)
  for (const path of ['/jobs/all', '/jobs/history', '/jobs/scheduled']) {
    assert.ok(!html.includes('href="' + path + '"'), path)
  }
  for (const path of ['/jobs/overview', '/jobs/favorites', '/jobs/recent', '/jobs/library']) {
    assert.ok(html.slice(0, list).includes('href="' + path + '"'), path)
  }
  const rows = html.slice(list).split('class="space nest-menu"').slice(1)
  assert.equal(rows.length, spaces.length)
  for (const [i, row] of rows.entries()) {
    const [job, settings] = row.split('</a>')
    assert.ok(job.includes('<span class="item-title">' + spaces[i].name + '</span>'))
    assert.ok(job.includes('href="/jobs/w/' + spaces[i].slug + '/jobs"'))
    assert.ok(settings.includes('href="/jobs/w/' + spaces[i].slug + '/settings"'))
  }
})

test('viewing all executions or schedules keeps the overview highlighted without sidebar shortcuts', async () => {
  const router = await setup()
  for (const name of ['AllExecutions', 'ScheduledJobs']) {
    await router.push({ name })
    assert.equal(router.currentRoute.value.name, name)
    const html = await renderSidebar(router, [])
    const [overview] = html.split('</a>')
    assert.ok(overview.includes('href="/jobs/overview"'))
    assert.ok(overview.includes('el-menu-item is-active'))
    assert.ok(!html.includes('href="' + router.currentRoute.value.path + '"'))
  }
})

test('workspace selection follows the workspace ref even on settings and in icon mode', async () => {
  const spaces = [TEAM, TEAM.slice(0, -1) + 'c'].map((id, i) => ({
    id, type: 'team', slug: 'sre-' + i, name: 'SRE-Prod-' + i
  }))
  const router = await setup('/jobs/settings?workspace=' + spaces[1].id)
  for (const collapsed of [false, true]) {
    const html = await renderSidebar(router, spaces, spaces[1].id, collapsed)
    const rows = html.split('class="space nest-menu"').slice(1)
    assert.equal(rows.length, 2)
    assert.ok(!rows[0].includes('el-menu-item is-active'))
    assert.ok(rows[1].includes('el-menu-item is-active'))
    assert.ok(rows[1].includes('aria-label="SRE-Prod-1"'))
    assert.equal(html.includes('el-menu--collapse'), collapsed)
    assert.equal(html.includes('sidebar-submenu'), !collapsed)
    assert.equal(html.includes('href="#icon-tree-chevron"'), !collapsed)
    if (!collapsed) assert.match(html, /<svg [^>]*fill="none"[^>]*class="chevron"/)
    assert.equal(html.match(/aria-current="page"/g)?.length, 1)
    assert.ok(rows[1].includes('aria-current="page"'))
    assert.equal(html.includes('href="/jobs/w/sre-1/settings'), !collapsed)
  }
})

test('workspace TabView follows accepted routes and leaves nested tabs to the page', async () => {
  const router = await setup('/jobs/w/devops/resources?tab=projects')
  const TabView = await menuComponent('layout/components/TabPage/TabView', {
    Icon: ({ icon }) => Vue.h('i', { 'data-icon': icon }), toSentenceCase: value => value
  })
  const permissions = { isTeam: true, quickRun: false }
  const WorkspaceTabs = await menuComponent('views/ops/Workspace/WorkspaceTabs', {
    TabView, ...opsWorkspace,
    mapGetters: () => ({ current: () => ({ name: 'SRE-Prod' }), perms: () => permissions })
  })
  async function renderTabs() {
    const app = Vue.createSSRApp(WorkspaceTabs)
    app.use(router)
    app.config.globalProperties.$t = key => key
    app.directive('sanitize', {})
    let backToList
    app.component('ElButton', {
      render() {
        backToList = this.$attrs.onClick
        return Vue.h('button', this.$slots.default())
      }
    })
    for (const name of ['ElIcon', 'ElTooltip', 'InfoFilled', 'ElDropdown',
      'ElDropdownMenu', 'ElDropdownItem', 'MoreFilled', 'SvgIcon']) app.component(name, stub)
    let controls
    app.component('ElTabs', {
      inheritAttrs: false,
      props: ['modelValue', 'beforeLeave', 'onTabClick'],
      render() {
        controls = this.$props
        return Vue.h('div', this.$slots.default())
      }
    })
    app.component('ElTabPane', { render() { return Vue.h('span', this.$slots.label()) } })
    const html = await renderToString(app)
    return { html, controls, backToList }
  }
  const { html, controls } = await renderTabs()
  assert.match(html, /SRE-Prod/)
  assert.match(html, /page-submenu/)
  assert.ok(!html.includes('QuickAdhoc'))
  assert.equal(controls.modelValue, 'JobManagement')
  assert.doesNotMatch(html, /nav-folder/)
  assert.equal(router.currentRoute.value.query.tab, 'projects')
  assert.equal(controls.beforeLeave('Execution'), false)
  const removeGuard = router.beforeEach(() => false)
  const select = (paneName) => new Promise(resolve => {
    const remove = router.afterEach(() => { remove(); resolve() })
    controls.onTabClick({ paneName })
  })
  await select('Execution')
  assert.equal(router.currentRoute.value.fullPath, '/jobs/w/devops/resources?tab=projects')
  removeGuard()
  await select('Execution')
  assert.equal(router.currentRoute.value.fullPath, '/jobs/w/devops/executions')
  assert.equal((await renderTabs()).controls.modelValue, 'Execution')
  permissions.quickRun = true
  await router.push('/jobs/w/devops/jobs/j1')
  const detail = await renderTabs()
  assert.doesNotMatch(detail.html, /QuickAdhoc|BackToList/)
  assert.deepEqual([...detail.html.matchAll(/data-icon="([^"]+)"/g)].map(match => match[1]),
    ['nav-tasks', 'nav-history', 'nav-setting'])
  assert.equal(detail.controls.modelValue, 'JobManagement')
  await router.push('/jobs/w/devops/schedules?oid=o1')
  assert.equal((await renderTabs()).controls.modelValue, 'JobManagement')
  await router.push('/jobs/w/devops/quick-job?tab=file&oid=o1')
  const quick = await renderTabs()
  assert.equal(quick.controls.modelValue, 'JobManagement')
  assert.doesNotMatch(quick.html, /QuickAdhoc/)
  assert.match(quick.html, /BackToList/)
  await quick.backToList()
  assert.equal(router.currentRoute.value.fullPath, '/jobs/w/devops/jobs?oid=o1')
  await router.push('/jobs/w/devops/settings?tab=members')
  assert.equal((await renderTabs()).controls.modelValue, 'OpsWorkspaceSettings')
  assert.equal(router.currentRoute.value.query.tab, 'members')

  router.removeRoute('JobManagement')
  await router.push('/jobs/w/devops/resources?tab=projects')
  assert.equal((await renderTabs()).controls.modelValue, 'ScriptList')
  router.removeRoute('ScriptList')
  await router.push('/jobs/w/devops/inventories')
  assert.equal((await renderTabs()).controls.modelValue, 'InventoryList')
  await router.push('/jobs/w/devops/quick-job?tab=file')
  const fileOnly = await renderTabs()
  assert.equal(fileOnly.controls.modelValue, 'QuickAdhoc')
  assert.doesNotMatch(fileOnly.html, /BackToList/)
})

const Page = {
  props: { hideHeading: Boolean },
  render() {
    return Vue.h('main', [
      !this.hideHeading && Vue.h('h1', this.$slots.headingRightSide?.()), this.$slots.default?.()
    ])
  }
}

test('execution lists keep the page heading only outside workspace tabs', async () => {
  const GenericListPage = await menuComponent('layout/components/GenericListDrawerPage/index', {
    Page, DrawerListTable: () => Vue.h('table')
  })
  const source = await readFile(new URL('../src/views/ops/Execution/index.vue', import.meta.url), 'utf8')
  const { code } = compile(parse(source).descriptor.template.content, {
    mode: 'function', prefixIdentifiers: true
  })
  for (const path of ['/jobs/history', '/jobs/w/devops/executions']) {
    const router = await setup(path)
    const { joined, sectionNav } = router.currentRoute.value.meta
    const app = Vue.createSSRApp({
      components: { GenericListPage, ExecutionDetailDialog: stub },
      render: new Function('Vue', code)(Vue),
      setup: () => ({ joined: Boolean(joined), headerActions: {}, tableConfig: {}, showExecutionDetailDialog: false })
    })
    const html = await renderToString(app)
    assert.match(html, /<table/)
    assert.equal(html.includes('<h1'), !sectionNav)
  }
})

test('quick inventory preview discards stale results when switching from commands to files', async () => {
  const picker = await menuComponent('views/ops/QuickRun/QuickInventoryPicker', {
    Select2: stub, TargetsPreview: stub, INVENTORIES_URL: '/inventories/', ...quickTargets
  })
  const command = Promise.withResolvers()
  const selections = []
  const vm = {
    ...picker.data(), inventoryId: 'prod', module: 'shell', upload: false,
    $emit: (_, targets) => selections.push(targets),
    $axios: { get: (_, { params }) => params.action === 'execute' ? command.promise :
      Promise.resolve({ runnable: [{ id: 'file', account: 'upload' }], error: [] }) }
  }
  const pending = picker.methods.load.call(vm)
  vm.upload = true
  await picker.methods.load.call(vm)
  command.resolve({ runnable: [{ id: 'shell', account: 'admin' }], error: [] })
  await pending
  assert.deepEqual(selections.map(item => item.assets), [[], [], ['file']])
  assert.equal(vm.preview.hosts[0].account, 'upload')
  vm.inventoryId = ''
  await picker.methods.load.call(vm)
  assert.deepEqual(selections.at(-1).assets, [])
  assert.equal(vm.preview, null)
})

test('quick run separates manual and inventory selections and keeps coverage in account hints', async () => {
  const quick = await menuComponent('views/ops/QuickRun/index', {
    ...quickTargets, Page, SegmentedControl: stub, WorkspacePoolAssetPicker: stub,
    SelectJobAssetDialog: stub, defineAsyncComponent: () => stub
  })
  const vm = {
    ...quick.data.call({ $route: { query: {} } }),
    perms: { quickRun: true }, $hasPerm: perm => perm === 'ops.view_inventory',
    $axios: { post: async () => [{ username: 'ops', total: 2 }] }
  }
  assert.equal(quick.computed.canUseInventory.call(vm), true)
  quick.methods.setTargets.call(vm, ['web', 'db'])
  vm.targets = quick.computed.targets.call(vm)
  await quick.methods.suggestAccounts.call(vm, '', rows => {
    assert.deepEqual(rows, [{ value: 'ops', total: 2 }])
  })
  vm.usingInventory = true
  assert.deepEqual(quick.computed.targets.call(vm).assets, [])
  assert.equal(quick.computed.request.call(vm), null)
  vm.usingInventory = false
  assert.deepEqual(quick.computed.targets.call(vm).assets, ['web', 'db'])
  vm.fileOnly = true
  assert.equal(quick.computed.canUseInventory.call(vm), false)
  vm.fileOnly = false
  vm.perms.quickRun = false
  assert.equal(quick.computed.canUseInventory.call(vm), false)
})

test('workspace resources keep permitted sections, old inventory links and deep links', async () => {
  const Resources = await menuComponent('views/ops/Template/index', {
    ...jobSections, Page, WorkspaceSectionSelect: stub, defineAsyncComponent: () => stub
  })
  const vm = {
    $router: await setup(), $route: { name: 'InventoryList', params: {}, query: {} }, $t: key => key,
    $hasPerm: perm => ['ops.view_script', 'ops.view_variableset'].includes(perm)
  }
  vm.sections = Resources.computed.sections.call(vm)
  assert.deepEqual(vm.sections.map(item => item.value), ['projects', 'variables'])
  assert.equal(Resources.computed.activeMenu.call(vm), 'variables')
  vm.$route.query.tab = 'scripts'
  assert.equal(Resources.computed.activeMenu.call(vm), 'projects')
  vm.$route.query.tab = 'credentials'
  assert.equal(Resources.computed.activeMenu.call(vm), 'variables')
  vm.$hasPerm = () => true
  vm.sections = Resources.computed.sections.call(vm)
  assert.deepEqual(vm.sections.map(item => item.label), [
    'JobList', 'OpsRevision.Fields.project', 'OpsInventory.Title', 'OpsVariableSet.Variables'
  ])
  assert.deepEqual(vm.sections.filter(item => item.divided).map(item => item.value), ['projects', 'inventories'])
  vm.$route.query.tab = 'projects'
  assert.equal(Resources.computed.activeMenu.call(vm), 'projects')
  vm.$router.removeRoute('JobManagement')
  vm.$router.removeRoute('ScriptList')
  vm.$hasPerm = perm => perm === 'ops.view_credential'
  vm.sections = Resources.computed.sections.call(vm)
  assert.equal(Resources.computed.activeMenu.call(vm), 'variables')
  assert.equal(vm.sections[0].to.path, '/jobs/inventories')
})

test('workspace sections switch to a compact selector and honor scoped approval links', async () => {
  const router = await setup('/jobs/w/devops/settings?tab=approvals&approvalScope=current&approvalStatus=approved&oid=o1')
  const current = { id: TEAM, type: 'team' }
  const perms = { isTeam: true, edit: true }
  let width = 1100
  let controls
  let measurements
  const WorkspaceSectionSelect = await menuComponent('views/ops/Workspace/WorkspaceSectionSelect', {
    ref: Vue.ref,
    useContainerWidth: () => Vue.ref(measurements.shift()),
    SegmentedControl: (props) => {
      controls = props
      return Vue.h('div', props.options.map(item => item.label))
    }
  })
  const Settings = await menuComponent('views/ops/Workspace/index', {
    ...opsWorkspace, Page, WorkspaceSectionSelect,
    mapGetters: () => ({
      current: () => current, workspaces: () => [current], perms: () => perms, approvalCount: () => 3
    }),
    defineAsyncComponent: () => stub, DetailCard: stub, TwoCol: stub, QuickActions: stub,
    WorkspaceAssetPool: stub, WorkspaceAssetRequests: stub, WorkspaceFormDialog: stub,
    WorkspaceInfo: () => Vue.h('article', 'workspace-info'),
    AssetApprovals: () => Vue.h('article', 'approval-inbox'),
    WorkspaceMembers: () => Vue.h('article', 'member-list')
  })
  async function renderSettings() {
    measurements = [width, 480] // available width and intrinsic width of all labels
    const app = Vue.createSSRApp(Settings)
    app.use(router)
    Object.assign(app.config.globalProperties, {
      $t: key => key, $hasPerm: () => false, $store: { state: { users: { profile: {} } } }
    })
    for (const name of ['SvgIcon', 'ElAlert', 'ElEmpty', 'ElButton']) app.component(name, stub)
    app.component('ElSelect', (_, { slots }) => Vue.h('select', slots.default()))
    app.component('ElOption', ({ label }) => Vue.h('option', label))
    return renderToString(app)
  }
  const html = await renderSettings()
  assert.doesNotMatch(html, /<h1|tab-page|<select/)
  assert.match(html, /approval-inbox/)
  assert.match(html, /OpsWorkspace.AssetApprovals/)
  assert.deepEqual(controls.options.find(item => item.value === 'approvals'), {
    value: 'approvals', label: 'OpsWorkspace.AssetApprovals'
  })
  assert.equal(controls['model-value'], 'approvals')
  assert.ok(!html.includes('OpsWorkspace.AutoApprovalRules'))
  await controls.onChange('members')
  assert.equal(router.currentRoute.value.fullPath, '/jobs/w/devops/settings?tab=members&oid=o1')
  assert.match(await renderSettings(), /member-list/)
  width = 360
  const compact = await renderSettings()
  assert.match(compact, /<select/)
  assert.match(compact, /<option>OpsWorkspace.AssetApprovals<\/option>/)
  assert.doesNotMatch(compact, /<nav/)
  perms.edit = false
  await router.replace('/jobs/w/devops/settings?tab=requests')
  const restricted = await renderSettings()
  assert.match(restricted, /workspace-info/)
  assert.doesNotMatch(restricted, /OpsWorkspace.MyRequests/)
})

test('the sidebar follows the current workspace', () => {
  const hidden = (name) => findRoute(jobConsole.children, name).hidden()
  perms.isTeam = false
  perms.quickRun = true
  assert.equal(hidden('QuickAdhoc'), false)
  perms.isTeam = true
  perms.quickRun = false
  assert.equal(hidden('QuickAdhoc'), true)
  perms.isTeam = false
  perms.quickRun = true
})

test('the job console is its own view with the workbench organizations', () => {
  assert.equal(jobConsole.path, '/jobs/')
  assert.equal(jobConsole.meta.view, 'jobs')
  assert.equal(jobConsole.meta.showNavSwitcher(), true)
  assert.equal(jobConsole.meta.hidden(), false)
  assert.ok(jobConsole.meta.sidebarMenu)
})

test('job console URLs from before the resource rename open the new pages', async () => {
  for (const [from, to] of [
    ['/jobs/job', '/jobs/job-templates'],
    ['/jobs/job/j1?oid=o1', '/jobs/job-templates/j1?oid=o1'],
    ['/jobs/job/create?type=playbook', '/jobs/job-templates/create?type=playbook'],
    ['/jobs/templates', '/jobs/scripts'],
    ['/jobs/templates?tab=Playbook&oid=o1', '/jobs/scripts?oid=o1&tab=projects'],
    ['/jobs/command/c1/update', '/jobs/scripts/c1/update'],
    ['/jobs/playbook/p1#files', '/jobs/projects/p1#files']
  ]) {
    const router = await setup(from)
    assert.equal(router.currentRoute.value.fullPath, to, from)
  }
})

test('workspace job toolbar offers quick run independently of creation and scheduling', async () => {
  const { copyTargets } = await import('../src/views/ops/Library/library.js')
  const page = await readFile(new URL('../src/views/ops/Job/index.vue', import.meta.url), 'utf8')
  const { code } = compile(parse(page).descriptor.template.content, {
    mode: 'function', prefixIdentifiers: true
  })
  const current = { id: TEAM, type: 'team', my_actions: ['edit'] }
  const JobCreateMenu = await menuComponent('views/ops/Job/JobCreateMenu', {
    Dialog: stub,
    DataActions: () => Vue.h('button', 'standalone'),
    mapGetters: () => ({
      current: () => current, workspaces: () => [current], perms: () => opsWorkspace.getWorkspacePerms(current)
    }),
    copyTargets, ...opsWorkspace
  })
  for (const options of [
    {}, { editable: false }, { quick: false }, { joined: true }, { scheduled: true },
    { root: true }, { hasRoute: false }, { canAdd: false }
  ]) {
    const { joined = false, scheduled = false, root = false, editable = true,
      quick = true, hasRoute = true, canAdd = true } = options
    const router = await setup('/jobs/w/devops/jobs?oid=o1&workspace_org=o2&search=test')
    if (!hasRoute) router.removeRoute('QuickAdhoc')
    current.capabilities = { ops: { quick_run: quick } }
    current.my_actions = editable ? ['edit'] : ['view']
    let toolbar, filter
    const app = Vue.createSSRApp({
      render: new Function('Vue', code)(Vue),
      components: {
        JobCreateMenu,
        WorkspaceSectionSelect: (props) => {
          filter = props
          return Vue.h('div')
        },
        Page,
        GenericListTable: {
          props: ['headerActions'],
          render() {
            toolbar = this.headerActions
            return Vue.h('div', 'list')
          }
        }
      },
      setup: () => ({
        joined, scheduled, onJobFilter() {}, openCreate() {}, headerActions: { hasCreate: false }, quickFilters: [],
        sections: joined ? [] : jobSections.jobSections({
          $router: router, $route: router.currentRoute.value, $t: k => k, $hasPerm: () => true
        }),
        createDrawer: null, detailDrawer: null, tableConfig: {},
        showRunOptionsDialog: false, showRunVersionDialog: false,
        showVariableDialog: false, publishing: false
      })
    })
    for (const name of ['JobRunOptionsDialog', 'RunVersionDialog', 'SetVariableDialog',
      'LibraryItemDialog', 'ElForm', 'ElFormItem', 'ElSelect', 'ElOption']) app.component(name, stub)
    Object.assign(app.config.globalProperties, {
      $store: { getters: { currentOrgIsRoot: root } },
      $router: router, $route: router.currentRoute.value, $t: key => key,
      $hasPerm: perm => perm !== 'ops.add_jobtemplate' || canAdd
    })
    const html = await renderToString(app)
    assert.ok(html.includes('list'))
    assert.equal(html.includes('<h1'), joined)
    assert.ok(!html.includes('standalone'))
    assert.equal(filter?.active, joined ? undefined : 'jobs')
    if (!joined) assert.deepEqual(filter.options.map(item => item.value),
      ['jobs', 'projects', 'inventories', 'variables'])
    assert.equal(toolbar.hasCreate, false)
    assert.equal(toolbar.moreCreates?.name, editable && !root ? 'actionMoreCreate' : undefined)
    const showQuickRun = !joined && !root && quick && hasRoute && canAdd
    assert.equal(toolbar.extraActions.length, showQuickRun ? 1 : 0)
    if (showQuickRun) {
      const [action] = toolbar.extraActions
      assert.equal(action.title, 'OpsJobConsole.QuickRun')
      assert.equal(action.icon, 'nav-bolt')
      await action.callback()
      assert.equal(router.currentRoute.value.fullPath, '/jobs/w/devops/quick-job?oid=o1&workspace_org=o2')
    }
  }
})

test('creation opens the selected type in an editable workspace and carries the schedule choice', async () => {
  const { copyTargets } = await import('../src/views/ops/Library/library.js')
  const source = await readFile(new URL('../src/views/ops/Job/JobCreateMenu.vue',import.meta.url),'utf8')
  const script = source.split('<script>')[1].split('</script>')[0].replace(/^import .*$/gm,'').replace('export default','return')
  const component = new Function('Dialog','DataActions','mapGetters','copyTargets','workspaceRef','isTeamWorkspace',script)(
    {},{},()=>({}),copyTargets,opsWorkspace.workspaceRef,opsWorkspace.isTeamWorkspace
  )
  const calls = []
  const team = {id:TEAM,type:'team',my_actions:['view','edit']}
  const personal = {id:'mine',type:'personal',my_actions:['edit']}
  const viewer = {id:'read-only',type:'team',my_actions:['view']}
  const vm = { ...component.methods, joined:true,scheduled:true,workspaces:[personal,team,viewer],$router:{push: target => calls.push(target)}}
  vm.targets = component.computed.targets.call(vm)
  assert.deepEqual(vm.targets,[personal,team])
  vm.$t = key => key
  vm.$hasPerm = () => true
  vm.$router.hasRoute = () => true
  vm.$route = { query: { oid: 'o1' } }
  vm.$store = { getters: { currentOrgIsRoot: false } }
  const create = component.computed.createAction.call(vm)
  assert.equal(create.name, 'actionMoreCreate')
  assert.equal(create.split, true)
  assert.deepEqual(create.dropdown.map(item => item.name), ['project', 'library'])
  create.callback(create.dropdown[0])
  assert.equal(vm.choosing,true)
  assert.equal(calls.length,0)
  vm.target=TEAM
  vm.create()
  assert.deepEqual(calls.pop(), {
    name: 'WorkspaceSchedules', query: { workspace: TEAM, oid: 'o1' }, state: { createJobType: 'project' }
  })
  vm.targets=[personal]
  vm.scheduled=false
  create.callback(create)
  assert.deepEqual(calls.pop(), {
    name: 'JobManagement', query: { workspace: 'personal', oid: 'o1' }, state: { createJobType: 'adhoc' }
  })
  vm.joined = false
  vm.$emit = (...args) => calls.push(args)
  create.callback(create.dropdown[0])
  assert.deepEqual(calls.pop(), ['create', 'project'])
  vm.choose('playbook')
  assert.deepEqual(calls.pop(), ['create', 'playbook'])
  vm.choose('adhoc')
  assert.deepEqual(calls.pop(), ['create', 'adhoc'])
  vm.choose('library')
  assert.deepEqual(calls.pop(),{name:'OpsLibrary'})
  vm.$hasPerm = () => false
  vm.$router.hasRoute = name => name === 'JobCreate'
  const plain = component.computed.createAction.call(vm)
  assert.equal(plain.dropdown, null)
  plain.callback(plain)
  assert.deepEqual(calls.pop(), ['create', 'adhoc'])
})

test('all six job sections share the workspace without carrying unrelated list state', async () => {
  const router = await setup('/jobs/w/devops/jobs?oid=o1&workspace_org=o2&search=old')
  const selector = await menuComponent('views/ops/Workspace/WorkspaceSectionSelect', {
    SegmentedControl: stub
  })
  const vm = {
    $router: router, get $route() { return router.currentRoute.value },
    $t: key => key, $hasPerm: () => true, active: 'jobs'
  }
  for (const tab of ['projects', 'inventories', 'variables', 'jobs']) {
    vm.options = jobSections.jobSections(vm)
    await selector.methods.select.call(vm, tab)
    assert.equal(vm.$route.params.workspaceSlug, 'devops')
    assert.equal(vm.$route.query.oid, 'o1')
    assert.equal(vm.$route.query.workspace_org, 'o2')
    assert.equal(vm.$route.query.search, undefined)
    assert.equal(vm.$route.name, tab === 'jobs' ? 'JobManagement' : 'ScriptList')
    assert.equal(vm.$route.query.tab, tab === 'jobs' ? undefined : tab)
    vm.active = tab
  }
})

test('the workspace schedule shortcut combines with type and controls the creation preset', async () => {
  const types = [{ value: 'script', label: 'Script' }]
  const filters = jobSections.jobQuickFilters(key => key, types, false, true)
  const [type, schedule] = filters.map(item => item.options[0])
  assert.equal(schedule.active, true)
  assert.equal(schedule.label, 'OpsWorkspace.ScheduledJobs')
  assert.equal(jobSections.jobQuickFilters(key => key, types, true, true).length, 1)
  const page = await readFile(new URL('../src/views/ops/Job/index.vue', import.meta.url), 'utf8')
  const script = parse(page).descriptor.script.content
  const methods = new Function('return {' + script.slice(script.lastIndexOf('  methods: {')))().methods
  let create
  const vm = { ...methods, $refs: { list: { onCreate: value => { create = value.jobCreate } } } }
  vm.onJobFilter({ ...type.filter, ...schedule.filter })
  vm.openCreate('script')
  assert.deepEqual(create, { type: 'script', scheduled: '1' })
  vm.onJobFilter(type.filter)
  vm.openCreate('script')
  assert.deepEqual(create, { type: 'script' })
})

test('job sections group the controls and keep every choice in the compact layout', async () => {
  const router = await setup('/jobs/w/devops/jobs')
  const options = jobSections.jobSections({
    $router: router, $route: router.currentRoute.value, $t: key => key, $hasPerm: () => true
  })
  const SegmentedControl = await menuComponent('components/Common/SegmentedControl/index')
  let widths
  const selector = await menuComponent('views/ops/Workspace/WorkspaceSectionSelect', {
    SegmentedControl, ref: Vue.ref, useContainerWidth: () => Vue.ref(widths.shift())
  })
  async function render(width) {
    widths = [width, 500]
    const app = Vue.createSSRApp(selector, { options, label: 'Jobs', active: 'jobs' })
    app.provide(ID_INJECTION_KEY, { prefix: 1, current: 0 })
    app.component('ElSegmented', ElSegmented)
    app.component('ElSelect', (_, { slots }) => Vue.h('select', slots.default()))
    app.component('ElOption', ({ label }) => Vue.h('option', label))
    return renderToString(app)
  }
  const wide = await render(960)
  assert.doesNotMatch(wide, /<select/)
  assert.equal(wide.match(/type="radio"/g)?.length, 4)
  assert.deepEqual([...wide.matchAll(/class="section-start">([^<]+)/g)].map(m => m[1]), [
    'OpsRevision.Fields.project', 'OpsInventory.Title'
  ])
  const narrow = await render(320)
  assert.deepEqual([...narrow.matchAll(/<option>([^<]+)/g)].map(m => m[1]), options.map(item => item.label))
})
