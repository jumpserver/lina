import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createMemoryHistory, createRouter } from 'vue-router'
import * as Vue from 'vue'
import { compile } from '@vue/compiler-dom'
import { parse } from '@vue/compiler-sfc'
import { ElMenu, ElMenuItem, ElScrollbar, ElSegmented, ID_INJECTION_KEY } from 'element-plus'
import { renderToString } from '@vue/server-renderer'
import * as recent from '../src/views/ops/QuickRun/recent.js'
import * as opsWorkspace from '../src/utils/jms/opsWorkspace.js'
import { hasHostResults, HOST_STATUSES } from '../src/utils/jms/executionHosts.js'
import * as jobSections from '../src/views/ops/Job/sections.js'
import { previewGroupRows, previewHostsOf } from '../src/utils/jms/targets.js'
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

test('execution links restore available host filters after loading without sharing table state', async () => {
  const router = await setup(`/jobs/w/team/executions/${EXECUTION}?oid=o1&search=private&page=3`)
  let copied
  const page = await menuComponent('views/ops/Execution/ExecutionDetail/index', {
    GenericDetailPage: stub, JobExecutionDetail: stub, JobExecutionHosts: stub, PlayStages: stub,
    useRunRefresh() {}, openTaskPage() {}, hasHostResults, HOST_STATUSES,
    isOverlayRuntime: vm => vm.drawer, rowLocation: opsWorkspace.rowLocation,
    window: { location: { href: 'https://example.org/' } },
    copyText: value => { copied = new URL(value) }
  })
  const row = { id: EXECUTION, workspace_id: TEAM, host_counts: { failed: 1, changed: 1 } }
  const initial = () => page.data.call({ $t: key => key })
  const vm = Vue.reactive({
    ...page.methods, ...initial(),
    $store: { getters: { 'opsWorkspace/workspaces': [] }, state: { opsWorkspace: { orgId: 'o1' } } },
    $router: Vue.markRaw(router),
    get $route() { return router.currentRoute.value },
    get executionQuery() { return page.computed.executionQuery.call(this) }
  })
  const stop = Vue.watch(() => vm.executionQuery, page.watch.executionQuery.bind(vm))
  assert.deepEqual(vm.$route.meta.cacheIgnoreQueryKeys, ['hostStatus'])
  vm.JobExecutionDetail = row
  await vm.openExecutionHosts('failed')
  await Vue.nextTick()
  vm.copyLink()
  const link = router.resolve(copied.pathname + copied.search)
  assert.deepEqual(link.query, { workspace: TEAM, oid: 'o1', tab: 'JobExecutionHosts', hostStatus: 'failed' })

  Object.assign(vm, initial())
  await router.push(opsWorkspace.workspaceFromLocation(link).location)
  assert.equal(vm.config.activeMenu, 'JobExecutionDetail')
  vm.JobExecutionDetail = { id: EXECUTION }
  await Vue.nextTick()
  assert.equal(vm.config.activeMenu, 'JobExecutionDetail')
  vm.JobExecutionDetail = row
  await Vue.nextTick()
  assert.equal(vm.config.activeMenu, 'JobExecutionHosts')
  assert.equal(vm.hostFilter.value, 'failed')

  for (const [value, expected] of [['changed', 'changed'], ['skipped', 'all'], ['bad', 'all'], ['all', 'all']]) {
    await vm.openExecutionHosts(value)
    await Vue.nextTick()
    assert.equal(vm.hostFilter.value, expected)
  }
  assert.equal(vm.$route.query.hostStatus, undefined)
  vm.drawer = true
  const background = vm.$route.fullPath
  await vm.openExecutionHosts('failed')
  assert.equal(vm.hostFilter.value, 'failed')
  assert.equal(vm.$route.fullPath, background)
  stop()
})

test('scoped aliases retain route permissions, ids and nested resource tabs', async () => {
  const router = await setup()
  for (const [suffix, name] of [
    ['jobs', 'JobManagement'], ['jobs/create', 'JobCreate'], ['jobs/j1', 'JobDetail'],
    ['executions', 'Execution'], ['executions/e1', 'ExecutionDetail'],
    ['resources', 'ScriptList'], ['schedules', 'WorkspaceSchedules'], ['quick', 'QuickRunWorkspace'],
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
  assert.equal(router.hasRoute('WorkspaceAutoApprovalRuleUpdate'), false)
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
  for (const name of ['JobManagement','Execution','WorkspaceSchedules','ScriptList','InventoryList','OpsWorkspaceSettings','QuickAdhoc','QuickRunWorkspace']) {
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
  const TreeChevron = await menuComponent('components/Tree/TreeChevron')
  const ExecutionQueue = await menuComponent('views/ops/Workspace/components/ExecutionQueue', {
    SidebarMenuLink, TreeChevron, executionQueue: Vue.shallowRef(null), queueRefresh: Vue.ref(0),
    openTaskPage() {}, ...opsWorkspace
  })
  return menuComponent('views/ops/Workspace/WorkspaceSidebar', {
    SidebarMenu, SidebarMenuLink, WorkspaceFormDialog: stub, ExecutionQueue, TreeChevron,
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
    'JobConsoleOverview', 'FavoriteJobs', 'RecentJobs'
  ])
  vm.workspaces = [{ capabilities: { ops: { quick_run: true } } }]
  vm.$hasPerm = () => true
  assert.equal(sidebar.computed.links.call(vm)[1].name, 'QuickRunWorkspace')
  vm.$hasPerm = () => false
  assert.ok(!sidebar.computed.links.call(vm).some(link => link.name === 'QuickRunWorkspace'))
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
  app.component('Close', stub)
  app.component('CircleClose', stub)
  Object.assign(app.config.globalProperties, {
    $hideButtonTooltips: false, $t: key => key, $hasPerm: () => false,
    $store: { getters: {}, state: { opsWorkspace: { orgId: 'org' } }, dispatch() {} }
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
  for (const path of ['/jobs/overview', '/jobs/favorites', '/jobs/recent']) {
    assert.ok(html.slice(0, list).includes('href="' + path + '"'), path)
  }
  assert.ok(html.indexOf('href="/jobs/library"') > html.lastIndexOf('class="space nest-menu"'))
  const rows = html.slice(list).split('class="space nest-menu"').slice(1)
  assert.equal(rows.length, spaces.length)
  for (const [i, row] of rows.entries()) {
    const [job, settings] = row.split('</a>')
    assert.ok(job.includes('<span class="item-title">' + spaces[i].name + '</span>'))
    assert.ok(job.includes('href="/jobs/w/' + spaces[i].slug + '/jobs"'))
    assert.ok(settings.includes('href="/jobs/w/' + spaces[i].slug + '/settings"'))
  }
})

test('the market highlights its own shortcut and the cross-space schedule stays under overview', async () => {
  const router = await setup('/jobs/library')
  for (const [name, linkPath] of [['OpsLibrary', '/jobs/library'], ['ScheduledJobs', '/jobs/overview']]) {
    await router.push({ name })
    const html = await renderSidebar(router, [])
    const link = html.split('</a>').find(item => item.includes('href="' + linkPath + '"'))
    assert.ok(link.includes('el-menu-item is-active'))
  }
})

test('cross-workspace history stays reachable under overview and the market respects permissions', async () => {
  const router = await setup('/jobs/history?tab=failed')
  assert.equal(router.currentRoute.value.name, 'AllExecutions')
  assert.equal(router.currentRoute.value.meta.title, 'OpsJobConsole.AllExecutions')
  router.removeRoute('OpsLibrary')
  for (const collapsed of [false, true]) {
    const html = await renderSidebar(router, [], undefined, collapsed)
    assert.doesNotMatch(html, /href="\/jobs\/(history|library)"/)
    const overview = html.split('</a>').find(item => item.includes('href="/jobs/overview"'))
    assert.match(overview, /el-menu-item is-active/)
  }
})

test('the queue link stays below the library, follows scope and works in icon mode', async () => {
  for (const path of ['/jobs/history?tab=queue', '/jobs/w/devops/executions?tab=queue']) {
    const router = await setup(path)
    for (const collapsed of [false, true]) {
      const html = await renderSidebar(router, [], TEAM, collapsed)
      const index = html.indexOf('href="' + path + '"')
      assert.ok(index > html.indexOf('href="/jobs/library"'))
      assert.match(html.slice(index).split('</a>')[0], /el-menu-item is-active/)
      assert.doesNotMatch(html, /queue-toggle/)
    }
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
  assert.equal(controls.modelValue, 'ScriptList')
  assert.match(html, /nav-folder/)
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
    ['nav-tasks', 'nav-folder', 'nav-history', 'nav-setting'])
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

  for (const resource of ['inventories/i1', 'projects/p1', 'credentials/c1', 'variable-sets/v1']) {
    await router.push('/jobs/w/devops/' + resource)
    assert.equal((await renderTabs()).controls.modelValue, 'ScriptList', resource)
  }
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
  router.removeRoute('InventoryList')
  assert.doesNotMatch((await renderTabs()).html, /nav-folder/)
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
      components: { GenericListPage, ExecutionDetailDialog: stub, WorkspaceSectionSelect: stub },
      render: new Function('Vue', code)(Vue),
      setup: () => ({
        joined: Boolean(joined), headerActions: {}, filteredTable: {}, showExecutionDetailDialog: false,
        phase: 'all', phases: [], onRunsLoaded() {}
      })
    })
    app.config.globalProperties.$t = key => key
    const html = await renderToString(app)
    assert.match(html, /<table/)
    assert.equal(html.includes('<h1'), !sectionNav)
  }
})

test('quick inventory keeps the small selector available for empty, loaded and blocked inventories', async () => {
  const list = await menuComponent('views/ops/QuickRun/QuickAssetList', {
    ...recent,
    QuickTargetPanel: await menuComponent('views/ops/QuickRun/QuickTargetPanel'),
    Dialog: stub, ExecutionTargetPicker: props => Vue.h('button', props['button-label'])
  })
  const picker = await menuComponent('views/ops/QuickRun/QuickInventoryPicker', {
    INVENTORIES_URL: '/inventories/', ...quickTargets,
    Select2: props => Vue.h('select', { 'data-size': props.size, 'data-source': props.ajax.url }),
    TargetsPreview: await menuComponent('views/ops/Inventory/components/TargetsPreview', {
      SettingsExpandIcon: stub, previewGroupRows, previewHostsOf
    })
  })
  const render = async (inventoryId, result) => {
    let inventory = null
    const vm = {
      ...picker.data(), ...picker.methods, inventoryId, module: 'shell', upload: false,
      $axios: { get: async () => result },
      $emit: (_, targets) => { inventory = targets }
    }
    await vm.load()
    const { preview } = vm
    const app = Vue.createSSRApp({
      render: () => Vue.h(list, { modelValue: [], action: 'execute', inventory },
        () => Vue.h({ ...picker, data: () => ({ ...picker.data(), preview }) }, { inventoryId, empty: !inventoryId }))
    })
    for (const name of ['Monitor', 'ElIcon', 'Search', 'ElInput', 'Warning', 'Close',
      'ElTooltip', 'Switch', 'ElPagination', 'Check', 'Tickets']) app.component(name, stub)
    app.config.globalProperties.$t = key => key
    app.config.globalProperties.$hideButtonTooltips = true
    app.component('ElAlert', props => Vue.h('aside', props.title))
    app.component('ElButton', (_, { slots }) => Vue.h('button', slots.default?.()))
    app.component('ElCheckbox', (props, { slots }) => Vue.h('label', [
      Vue.h('input', { type: 'checkbox', checked: props['model-value'], disabled: props.disabled }),
      slots.default?.()
    ]))
    app.directive('loading', {})
    return renderToString(app)
  }
  const empty = await render('', null)
  assert.match(empty, /empty-device.*AddAsset.*picker-divider">Or<.*OpsInventory.AddFromInventory.*<select data-size="small" data-source="\/inventories\/"/)
  assert.doesNotMatch(empty, /inventory-preview|direct-switch/)
  const result = {
    runnable: [{ id: 'web', name: 'Web', ip: '192.0.2.1', account: 'deploy', required: true, sources: ['assets'] }],
    error: [{ id: 'db', name: 'Database', account: 'ops', error: 'Access denied', sources: ['assets', 'nodes'] }]
  }
  const loaded = await render('prod', result)
  assert.match(loaded, /class="count">1<.*<select.*inventory-preview.*<footer.*OpsInventory.InlineTargets/)
  assert.doesNotMatch(loaded.split('</header>')[0], /OpsInventory.InlineTargets/)
  assert.match(loaded, /OpsRevision.LatestPublished · OpsInventory.Total 2/)
  assert.match(loaded, /Web.*OpsInventory.RequiredAsset.*deploy.*192[.]0[.]2[.]1<[/]small>/)
  assert.doesNotMatch(loaded, /OpsInventory.FixedAsset/)
  assert.match(loaded, /Database.*ops.*Nodes.*Access denied/)
  assert.equal(loaded.match(/type="checkbox" checked disabled/g)?.length, 2)
  assert.equal(loaded.match(/type="checkbox"/g)?.length, 2)
  assert.doesNotMatch(loaded, /empty-device|picker-divider|OpsInventory.AddFromInventory|targets-preview__stats/)
  const blocked = await render('prod', { ...result, required_error: 'Blocked' })
  assert.match(blocked, /class="count">0<.*<select.*inventory-preview.*Blocked.*direct-switch/)
  const noHosts = await render('prod', { runnable: [], error: [] })
  assert.match(noHosts, /class="count">0<.*<select.*OpsInventory.NoHosts.*direct-switch/)
  assert.doesNotMatch(noHosts, /empty-device/)
})

test('quick inventory preview discards stale results when switching from commands to files', async () => {
  const picker = await menuComponent('views/ops/QuickRun/QuickInventoryPicker', {
    Select2: stub, TargetsPreview: stub, INVENTORIES_URL: '/inventories/', ...quickTargets
  })
  const command = Promise.withResolvers()
  const selections = []
  const vm = {
    ...picker.data(), ...picker.methods, inventoryId: '', module: 'shell', upload: false,
    $emit: (_, targets) => {
      vm.inventoryId = targets.inventoryId
      selections.push(targets)
    },
    $axios: { get: (_, { params }) => params.action === 'execute' ? command.promise :
      Promise.resolve({ runnable: [{ id: 'file', account: 'upload' }], error: [] }) }
  }
  vm.select('prod')
  const pending = vm.load()
  vm.upload = true
  await vm.load()
  command.resolve({ runnable: [{ id: 'shell', account: 'admin' }], error: [] })
  await pending
  assert.deepEqual(selections.map(item => item.assets), [[], ['file']])
  assert.equal(vm.preview.hosts[0].account, 'upload')
  const previous = vm.preview
  vm.upload = false
  const refresh = vm.load()
  assert.equal(vm.preview, previous)
  assert.deepEqual(selections.at(-1).assets, [])
  await refresh
  assert.equal(vm.preview.hosts[0].account, 'admin')
  const late = vm.load()
  vm.select('')
  await vm.load()
  await late
  assert.equal(selections.at(-1).inventoryId, '')
  assert.deepEqual(selections.at(-1).assets, [])
  assert.equal(vm.preview, null)
})

test('inventory checkboxes preserve the chosen subset on refresh and reset for another inventory', async () => {
  const picker = await menuComponent('views/ops/QuickRun/QuickInventoryPicker', {
    Select2: stub, TargetsPreview: stub, INVENTORIES_URL: '/inventories/', ...quickTargets
  })
  const web = { id: 'web', account: 'deploy' }
  const db = { id: 'db', account: 'ops', required: true }
  const extra = { id: 'extra', account: 'user' }
  let runnable = [web, db]
  let selection
  const vm = {
    ...picker.data(), ...picker.methods, inventoryId: 'prod', module: 'shell', upload: false,
    $emit: (_, targets) => { selection = targets },
    $axios: { get: async () => ({ runnable, error: [] }) },
    get selectionDisabled() { return picker.computed.selectionDisabled.call(this) }
  }
  await vm.load()
  assert.deepEqual(selection.assets, ['web', 'db'])
  vm.toggleHost(web, false)
  vm.toggleHost(db, false)
  assert.deepEqual(selection.assets, ['db'])
  runnable = [web, db, extra]
  vm.upload = true
  await vm.load()
  assert.deepEqual(selection.assets, ['db'])
  vm.toggleAll(true)
  assert.deepEqual(selection.assets, ['web', 'db', 'extra'])
  vm.toggleAll(false)
  assert.deepEqual(selection.assets, ['db'])
  vm.inventoryId = 'test'
  runnable = [web, extra]
  await vm.load()
  assert.deepEqual(selection.assets, ['web', 'extra'])
  vm.toggleAll(false)
  assert.deepEqual(selection.assets, [])
  vm.toggleHost(extra, true)
  assert.deepEqual(selection.assets, ['extra'])
})

async function quickRunComponent() {
  return menuComponent('views/ops/QuickRun/index', {
    ...quickTargets, Page, SelectJobAssetDialog: stub,
    SegmentedControl: props => Vue.h('nav', props.options.map(item => item.value).join(' ')),
    QuickAssetList: (props, { slots }) => Vue.h('section', [props.action, slots.default()]),
    defineAsyncComponent: () => stub
  })
}

test('quick runs use the inventory picker for both actions and keep standalone file transfers separate', async () => {
  const quick = await quickRunComponent()
  async function render(allowed, fileOnly = false, tab = 'command') {
    const app = Vue.createSSRApp({
      ...quick,
      components: { ...quick.components, QuickInventoryPicker: () => Vue.h('select', 'inventory') }
    }, { fileOnly })
    const perms = { quickRun: true }
    Object.assign(app.config.globalProperties, {
      $t: key => key, $route: { query: { tab } }, $hasPerm: perm => perm !== 'ops.view_inventory' || allowed,
      $store: { getters: { 'opsWorkspace/perms': perms, 'opsWorkspace/personalPerms': perms } }
    })
    for (const name of ['ElAlert', 'ElEmpty', 'ElAutocomplete', 'ElTooltip', 'ElIcon', 'InfoFilled']) app.component(name, stub)
    app.component('ElSelect', (_, { slots }) => Vue.h('select', slots.default()))
    app.component('ElOption', props => Vue.h('option', props.value))
    return renderToString(app)
  }
  const direct = await render(true)
  assert.match(direct, /<aside.*<section>execute.*<select>inventory<\/select>.*<\/section>.*<\/aside>/)
  assert.doesNotMatch(direct.split('</aside>')[0], /<nav/)
  assert.match(await render(true, false, 'file'), /<section>upload.*<select>inventory/)
  assert.doesNotMatch(await render(false), /inventory/)
  assert.match(direct, /<main class="quick-main".*command file/)
  assert.doesNotMatch(direct, /ExecutionAccount|WhenUnmatched|privileged_first/)
  const files = await render(true, true)
  assert.match(files, /ExecutionAccount.*WhenUnmatched/)
  assert.doesNotMatch(files, /<nav/)
})

test('quick runs keep the original workspace and organization across navigation', async () => {
  const quick = await quickRunComponent()
  const getters = { 'opsWorkspace/currentRef': TEAM, currentOrg: { id: 'org-a' } }
  const route = { path: '/jobs/w/team/quick', meta: { workspaceRef: TEAM }, query: { oid: 'org-b' } }
  const { requestConfig } = quick.data.call({ $route: route, $store: { getters } })
  getters.currentOrg.id = 'org-c'
  route.meta.workspaceRef = 'personal'
  assert.deepEqual(requestConfig.headers, { 'X-JMS-ORG': 'org-b', 'X-JMS-WORKSPACE': TEAM })
  for (const personal of [route, { path: '/workbench/file-transfer' }]) {
    const config = quickTargets.quickRunConfig(personal, getters)
    opsWorkspace.applyWorkspaceHeader(config, TEAM)
    assert.equal(config.workspace, false)
    assert.equal(config.headers['X-JMS-WORKSPACE'], undefined)
  }
})

test('quick run separates manual and inventory selections and keeps coverage in account hints', async () => {
  const quick = await quickRunComponent()
  const vm = {
    ...quick.data.call({ $route: { query: {} }, $store: store }),
    perms: { quickRun: true }, $hasPerm: perm => perm === 'ops.view_inventory',
    $axios: { post: async () => [{ username: 'ops', total: 2 }] }
  }
  const from = { params: { workspaceSlug: 'personal' }, query: {} }
  const to = { params: { workspaceSlug: 'devops' }, query: {} }
  vm.busy = true
  assert.notEqual(quick.beforeRouteUpdate.call(vm, to, from), false)
  assert.equal(quick.beforeRouteUpdate.call(vm, { ...from, query: { tab: 'file' } }, from), false)
  vm.busy = false
  vm.matching = true
  assert.equal(quick.beforeRouteUpdate.call(vm, to, from), false)
  vm.matching = false
  assert.notEqual(quick.beforeRouteUpdate.call(vm, to, from), false)
  assert.equal(quick.computed.canUseInventory.call(vm), true)
  vm.rows = [
    { id: 'web', name: 'Web', account: 'deploy', checked: true },
    { id: 'db', name: 'DB', account: '', checked: false }
  ]
  const selected = quick.computed.targets.call(vm)
  assert.equal(selected.missingAccounts, false)
  assert.deepEqual(selected.assets, ['web'])
  assert.deepEqual([...selected.accounts], [['web', 'deploy']])
  assert.deepEqual([...selected.assetNames], [['web', 'Web']])
  vm.rows[0].checked = false
  assert.deepEqual(quick.computed.targets.call(vm).assets, [])
  vm.rows[0].checked = true
  vm.rows[1].checked = true
  assert.equal(quick.computed.targets.call(vm).missingAccounts, true)
  vm.rows[1].account = 'ops'
  vm.targets = quick.computed.targets.call(vm)
  assert.equal(vm.targets.missingAccounts, false)
  assert.equal(vm.targets.accounts.get('db'), 'ops')
  vm.fileOnly = true
  quick.methods.setTargets.call(vm, ['web', 'db'])
  vm.targets = quick.computed.targets.call(vm)
  await quick.methods.suggestAccounts.call(vm, '', rows => {
    assert.deepEqual(rows, [{ value: 'ops', total: 2 }])
  })
  vm.fileOnly = false
  vm.canUseInventory = true
  vm.rows[1].checked = false
  vm.inventorySelection = quickTargets.inventoryTargets('prod')
  vm.usingInventory = quick.computed.usingInventory.call(vm)
  assert.deepEqual(quick.computed.targets.call(vm).assets, [])
  assert.equal(quick.computed.request.call(vm), null)
  vm.inventorySelection = quickTargets.inventoryTargets('prod', { runnable: [{ id: 'app', account: 'ops' }] })
  assert.deepEqual(quick.computed.targets.call(vm).assets, ['app'])
  quick.methods.clearInventory.call(vm)
  vm.usingInventory = quick.computed.usingInventory.call(vm)
  assert.deepEqual(quick.computed.targets.call(vm).assets, ['web'])
  assert.equal(vm.rows[1].account, 'ops')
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
    'OpsRevision.Fields.project', 'OpsInventory.Title', 'OpsJobConsole.VariablesAndCredentials'
  ])
  vm.$route.query.tab = 'projects'
  assert.equal(Resources.computed.activeMenu.call(vm), 'projects')
  vm.$router.removeRoute('JobManagement')
  vm.$router.removeRoute('ScriptList')
  vm.$hasPerm = perm => perm === 'ops.view_credential'
  vm.sections = Resources.computed.sections.call(vm)
  assert.equal(Resources.computed.activeMenu.call(vm), 'variables')
  assert.equal(vm.sections[0].to.path, '/jobs/inventories')
})

test('workspace sections switch to a compact selector and fall back to settings for retired approval links', async () => {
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
  assert.match(html, /workspace-info/)
  assert.doesNotMatch(html, /approval-inbox|AssetApprovals|AutoApprovalRules|MyRequests/)
  assert.equal(controls['model-value'], 'settings')
  await controls.onChange('members')
  assert.equal(router.currentRoute.value.fullPath, '/jobs/w/devops/settings?tab=members&oid=o1')
  assert.match(await renderSettings(), /member-list/)
  width = 360
  const compact = await renderSettings()
  assert.match(compact, /<select/)
  assert.match(compact, /<option>OpsWorkspace.AssetPool<\/option>/)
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

test('quick run moves into creation when available and stays accessible to operators', async () => {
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
    { root: true }, { hasRoute: false }, { canAdd: false }, { canAdd: false, files: true }
  ]) {
    const { joined = false, scheduled = false, root = false, editable = true,
      quick = true, hasRoute = true, canAdd = true, files = false } = options
    const router = await setup('/jobs/w/devops/jobs?oid=o1&workspace_org=o2&search=test')
    if (!hasRoute) router.removeRoute('QuickAdhoc')
    if (!canAdd) router.removeRoute('JobCreate')
    current.capabilities = { ops: { quick_run: quick } }
    current.my_actions = editable ? ['edit'] : ['view']
    let toolbar
    const app = Vue.createSSRApp({
      render: new Function('Vue', code)(Vue),
      components: {
        JobCreateMenu,
        WorkspaceSectionSelect: props => Vue.h('nav', props.active),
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
        joined, scheduled, sections: [], onRunsLoaded() {}, openCreate() {}, headerActions: { hasCreate: false }, quickFilters: [],
        createDrawer: null, detailDrawer: null, tableConfig: {},
        getDrawerTitle() {},
        showVariableDialog: false, publishing: false, confirmation: null
      })
    })
    for (const name of ['RunConfirmation', 'SetVariableDialog',
      'LibraryItemDialog', 'ElForm', 'ElFormItem', 'ElSelect', 'ElOption']) app.component(name, stub)
    Object.assign(app.config.globalProperties, {
      $store: { getters: { currentOrgIsRoot: root } },
      $router: router, $route: router.currentRoute.value, $t: key => key,
      $hasPerm: perm => perm === 'rbac.view_filemanager' ? files : [perm].flat().every(p => p !== 'ops.add_jobtemplate' || canAdd)
    })
    const html = await renderToString(app)
    assert.ok(html.includes('list'))
    assert.equal(html.includes('<h1'), joined)
    assert.ok(!html.includes('standalone'))
    if (joined) assert.doesNotMatch(html, /<nav/)
    else assert.ok(html.includes(scheduled ? 'WorkspaceSchedules' : 'JobManagement'))
    assert.equal(toolbar.hasCreate, false)
    const canCreate = editable && !root && canAdd
    assert.equal(toolbar.moreCreates?.name, canCreate ? 'actionMoreCreate' : undefined)
    const showQuickRun = !joined && !root && quick && hasRoute && (canAdd || files)
    const dropdownQuick = toolbar.moreCreates?.dropdown?.filter(item => item.name === 'quickRun') || []
    assert.equal(toolbar.extraActions.length, showQuickRun && !canCreate ? 1 : 0)
    assert.equal(dropdownQuick.length, showQuickRun && canCreate ? 1 : 0)
    if (showQuickRun) {
      const [action] = [...toolbar.extraActions, ...dropdownQuick]
      assert.equal(action.title, 'OpsJobConsole.QuickRun')
      assert.equal(action.icon, 'nav-bolt')
      await action.callback()
      assert.equal(router.currentRoute.value.fullPath, '/jobs/w/devops/quick-job?oid=o1&workspace_org=o2')
    }
  }
})

test('creation opens the selected type in an editable workspace and carries the schedule choice', async () => {
  const { copyTargets } = await import('../src/views/ops/Library/library.js')
  const component = await menuComponent('views/ops/Job/JobCreateMenu', {
    Dialog: stub, DataActions: stub, mapGetters: () => ({}), copyTargets, ...opsWorkspace
  })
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

test('resource sections share the workspace without carrying unrelated list state', async () => {
  const router = await setup('/jobs/w/devops/jobs?oid=o1&workspace_org=o2&search=old')
  const selector = await menuComponent('views/ops/Workspace/WorkspaceSectionSelect', {
    SegmentedControl: stub
  })
  const vm = {
    $router: router, get $route() { return router.currentRoute.value },
    $t: key => key, $hasPerm: () => true, active: 'jobs'
  }
  for (const tab of ['projects', 'inventories', 'variables']) {
    vm.options = jobSections.resourceSections(vm)
    await selector.methods.select.call(vm, tab)
    assert.equal(vm.$route.params.workspaceSlug, 'devops')
    assert.equal(vm.$route.query.oid, 'o1')
    assert.equal(vm.$route.query.workspace_org, 'o2')
    assert.equal(vm.$route.query.search, undefined)
    assert.equal(vm.$route.name, 'ScriptList')
    assert.equal(vm.$route.query.tab, tab)
    vm.active = tab
  }
})

test('schedule tab preserves workspace and organization and presets new jobs', async () => {
  const router = await setup('/jobs/w/devops/jobs?oid=o1&workspace_org=o2&search=old')
  const sections = jobSections.jobSections({ $router: router, $route: router.currentRoute.value, $t: key => key })
  assert.deepEqual(sections.map(s => s.label), ['OpsJobConsole.AllJobs', 'OpsJobConsole.Schedules'])
  await router.push(sections[1].to)
  assert.equal(router.currentRoute.value.fullPath, '/jobs/w/devops/schedules?oid=o1&workspace_org=o2')
  await router.push(sections[0].to)
  assert.equal(router.currentRoute.value.fullPath, '/jobs/w/devops/jobs?oid=o1&workspace_org=o2')
  const filters = jobSections.jobQuickFilters(key => key, [{ value: 'script', label: 'Script' }])
  assert.equal(filters.length, 1)
  assert.deepEqual(filters[0].options[0].filter, { execution_source: 'script' })
  const page = await readFile(new URL('../src/views/ops/Job/index.vue', import.meta.url), 'utf8')
  const script = parse(page).descriptor.script.content
  const methods = new Function('return {' + script.slice(script.lastIndexOf('  methods: {')))().methods
  let create
  const vm = { ...methods, $refs: { list: { onCreate: value => { create = value.jobCreate } } } }
  vm.scheduled = true
  vm.openCreate('script')
  assert.deepEqual(create, { type: 'script', scheduled: '1' })
  vm.scheduled = false
  vm.openCreate('script')
  assert.deepEqual(create, { type: 'script' })
})

test('resource sections keep every choice in the compact layout', async () => {
  const router = await setup('/jobs/w/devops/jobs')
  const options = jobSections.resourceSections({
    $router: router, $route: router.currentRoute.value, $t: key => key, $hasPerm: () => true
  })
  const SegmentedControl = await menuComponent('components/Common/SegmentedControl/index')
  let widths
  const selector = await menuComponent('views/ops/Workspace/WorkspaceSectionSelect', {
    SegmentedControl, ref: Vue.ref, useContainerWidth: () => Vue.ref(widths.shift())
  })
  async function render(width) {
    widths = [width, 500]
    const app = Vue.createSSRApp(selector, { options, label: 'Resource', active: 'projects' })
    app.provide(ID_INJECTION_KEY, { prefix: 1, current: 0 })
    app.component('ElSegmented', ElSegmented)
    app.component('ElSelect', (_, { slots }) => Vue.h('select', slots.default()))
    app.component('ElOption', ({ label }) => Vue.h('option', label))
    return renderToString(app)
  }
  const wide = await render(960)
  assert.doesNotMatch(wide, /<select/)
  assert.equal(wide.match(/type="radio"/g)?.length, 3)
  for (const option of options) assert.ok(wide.includes(option.label))
  const narrow = await render(320)
  assert.deepEqual([...narrow.matchAll(/<option>([^<]+)/g)].map(m => m[1]), options.map(item => item.label))
})
