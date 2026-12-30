import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { compileScript, parse } from '@vue/compiler-sfc'
import { compile } from '@vue/compiler-dom'
import { renderToString } from '@vue/server-renderer'
import * as Vue from 'vue'
import { createRenderer, h, computed, unref, markRaw, toRaw, nextTick, KeepAlive } from 'vue'
import { createRouter, createMemoryHistory } from 'vue-router'
import { createStore, mapGetters } from 'vuex'
import lodash from 'lodash'
import { detailMenuIcon } from '../src/layout/components/GenericDetailPage/menuIcon.js'

async function source(path) {
  return readFile(new URL(`../src/${path}`, import.meta.url), 'utf8')
}
async function load(path, dependencies = {}) {
  const raw = await source(path)
  const script = path.endsWith('.vue') ? parse(raw).descriptor.script.content : raw
  return new Function(
    ...Object.keys(dependencies),
    script
      .replace(/^import[\s\S]*?from ['"][^'"]+['"]\s*$/gm, '')
      .replace(/^export (const|let|var|function) /gm, '$1 ')
      .replace('export default', 'return')
  )(...Object.values(dependencies))
}
const routeTools = await import(
  `data:text/javascript;base64,${Buffer.from(await source('components/Drawer/route.js')).toString('base64')}`
)
const { closeDetailDrawer, readDrawerRoute, drawerRouteKey, DRAWER_QUERY_KEYS } = routeTools
const getRouteCacheKey = new Function(
  'DRAWER_QUERY_KEYS',
  (await source('utils/vue/routeView.js'))
    .replace(/^import .*$/gm, '')
    .replaceAll('export function', 'function') + '\nreturn getRouteCacheKey'
)(DRAWER_QUERY_KEYS)
const DRAWER_RUNTIME_CONTEXT = Symbol('drawer')
const TAB_NAVIGATION_CONTEXT = Symbol('tab')
const DRAWER_HEADER_CONTEXT = Symbol('drawerHeader')
const TAB_NAVIGATION_SCOPE = { LOCAL: 'local', ROUTE: 'route', DRAWER: 'drawer' }
const resolveRoute = (route, router) => {
  try {
    return router.resolve(route).matched.find((item) => item.name === route.name)
  } catch {
    return undefined
  }
}
const mixin = await load('components/Drawer/pageMixin.js', {
  markRaw,
  toRaw,
  mapGetters,
  _: lodash,
  resolveRoute,
  toLowerCaseExcludeAbbr: (value) => value,
  toSentenceCase: (value) => lodash.upperFirst(value)
})
const createContextService = await load('libs/context/index.js', { unref, DRAWER_RUNTIME_CONTEXT })
const Drawer = await load('components/Drawer/index.vue', {
  computed,
  getStoredDrawerWidth: () => '60%',
  useDrawerResize: () => ({}),
  resolveAsyncComponentCompat: (component) => component,
  DRAWER_HEADER_CONTEXT,
  DRAWER_RUNTIME_CONTEXT,
  TAB_NAVIGATION_CONTEXT,
  TAB_NAVIGATION_SCOPE
})
// Keep real component props/provide/lifecycle. Substitute only the DOM/Element
// Plus shell so these tests run with Vue's actual scheduler without a browser.
Drawer.render = function () {
  return this.visible && this.component
    ? h(this.component, { ...this.componentProps, key: this.componentKey })
    : null
}
const pageContentLayout = await load('layout/components/pageContentLayout.js', {
  unref,
  DRAWER_RUNTIME_CONTEXT
})
const TabPage = await load('layout/components/TabPage/index.vue', {
  pageContentLayout,
  PAGE_HEADING_HIDDEN: Symbol('pageHeadingHidden'),
  TabView: {},
  Page: {},
  TAB_NAVIGATION_CONTEXT,
  TAB_NAVIGATION_SCOPE,
  toSentenceCase: (value) => value,
  resolveAsyncComponentCompat: (value) => value,
  localStorage: { getItem() {}, setItem() {} }
})
TabPage.render = () => null
const events = []
const Host = await load('components/Drawer/RouteDrawerHost.vue', {
  Drawer,
  drawerPageMixin: mixin,
  closeDetailDrawer,
  drawerRouteKey,
  readDrawerRoute,
  TAB_NAVIGATION_SCOPE,
  eventBus: { emit: (...args) => events.push(args) }
})
Host.render = function () {
  return this.drawerComponent
    ? h(Drawer, {
        visible: this.drawerVisible,
        component: this.drawerComponent,
        componentKey: this.drawerGeneration,
        componentProps: this.mergedDrawerProps,
        tabNavigation: this.tabNavigation
      })
    : null
}
function renderer() {
  return createRenderer({
    createElement: () => ({ children: [] }),
    createText: (text) => ({ text }),
    createComment: (text) => ({ text }),
    setText() {},
    setElementText() {},
    patchProp() {},
    parentNode: (node) => node.parent,
    nextSibling: () => null,
    insert(node, parent) {
      node.parent = parent
      parent.children.push(node)
    },
    remove(node) {
      const list = node.parent?.children
      const i = list?.indexOf(node)
      if (i >= 0) list.splice(i, 1)
    }
  })
}
test('SDK document switches reuse the cached page and follow route navigation', async () => {
  const routes = await load('router/pam/integrations.js', {
    empty: {},
    i18n: { t: (value) => value }
  })
  const integration = routes[0].children.find(
    (route) => route.name === 'IntegrationApplicationList'
  )
  const path = '/pam/integrations/services'
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path, name: integration.name, meta: integration.meta, component: {} },
      { path: '/other', component: {} }
    ]
  })
  const SDKList = await load('views/accounts/Integration/SDKList.vue', {
    IBox: {},
    MarkdownRenderer: {},
    SegmentedControl: {}
  })
  const instances = []
  SDKList.created = function () {
    instances.push(this)
  }
  SDKList.render = () => null
  const app = renderer().createApp({
    render() {
      const route = router.currentRoute.value
      return h(KeepAlive, () =>
        route.name === integration.name && route.query.tab === 'docs'
          ? h(SDKList, { key: getRouteCacheKey(route, 'org-1') })
          : null
      )
    }
  })
  const requests = []
  app.config.globalProperties.$axios = {
    get: async (_url, { params }) => {
      requests.push(params.language)
      return { readme: 'documentation', runtime: params.language }
    }
  }
  app.use(router)
  await router.push({ path, query: { tab: 'docs' } })
  app.mount({ children: [] })
  await flush()

  const view = instances[0]
  const initialKey = getRouteCacheKey(router.currentRoute.value, 'org-1')
  for (const tab of ['agent', 'socket', 'sdk', 'protocol', 'sdk']) {
    view.selectDocumentation(tab)
    await flush()
    assert.equal(router.currentRoute.value.query.documentation, tab)
    assert.equal(getRouteCacheKey(router.currentRoute.value, 'org-1'), initialKey)
    assert.equal(instances.length, 1)
  }
  assert.deepEqual(requests, ['python'])

  view.selectSDKLanguage('go')
  await flush()
  assert.equal(router.currentRoute.value.query.sdk_language, 'go')
  assert.deepEqual(requests, ['python', 'go'])
  await router.replace({ path, query: { tab: 'docs', documentation: 'sdk', sdk_language: 'java' } })
  await flush()
  assert.equal(view.sdkLanguage, 'java')
  await router.push('/other?sdk_language=node')
  await flush()
  assert.equal(view.sdkLanguage, 'java')
  await router.push({ path, query: { tab: 'docs' } })
  await flush()
  assert.equal(view.documentationTab, 'overview')
  assert.equal(instances.length, 1)
  assert.notEqual(getRouteCacheKey(router.currentRoute.value, 'org-2'), initialKey)
  app.unmount()
})

async function flush() {
  for (let i = 0; i < 8; i++) {
    await nextTick()
    await new Promise((resolve) => setImmediate(resolve))
  }
}
async function fixture(initial = '/assets?tab=all', component = Host) {
  const captures = []
  const Detail = {
    data() {
      return { active: 'Basic', nested: false }
    },
    created() {
      captures.push({ id: this.$context.get('id'), action: this.$context.get('action'), vm: this })
    },
    render() {
      return h('div', [
        h(TabPage, {
          ref: 'tabs',
          activeMenu: this.active,
          'onUpdate:activeMenu': (value) => {
            this.active = value
          },
          submenu: [
            { name: 'Basic' },
            { name: 'Account' },
            { name: 'Hidden', hidden: true },
            { name: 'Disabled', disabled: true }
          ]
        }),
        this.nested ? h(Local, { ref: 'nested', createDrawer: Editor, updateDrawer: Editor }) : null
      ])
    }
  }
  const Editor = {
    created() {
      captures.push({ id: this.$context.get('id'), action: this.$context.get('action'), vm: this })
    },
    render: () => null
  }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/assets', name: 'AssetList', component: {}, meta: { title: 'Assets' } },
      {
        path: '/assets/:id',
        name: 'AssetDetail',
        component: Detail,
        meta: { title: 'AssetDetail' }
      },
      { path: '/assets/:id/update', name: 'AssetUpdate', component: Editor },
      { path: '/other', name: 'Other', component: {} }
    ]
  })
  await router.push(initial)
  const common = await load('store/modules/common.js', { optionUrlMeta() {} })
  const store = createStore({
    modules: { common },
    getters: {
      inDrawer: (state) => state.common.inDrawer,
      drawerCloseNonce: (state) => state.common.drawerCloseNonce,
      currentOrg: () => ({ id: 'org-1' })
    }
  })
  const app = renderer().createApp(component, {
    createDrawer: Editor,
    updateDrawer: component === Host ? undefined : Editor
  })
  app.use(store)
  app.use(router)
  app.use(createContextService({ router }))
  app.config.globalProperties.$t = (value) => value
  app.config.globalProperties.$log = { debug() {} }
  const vm = app.mount({ children: [] })
  await flush()
  return { app, vm, router, store, captures, Detail, Editor }
}
const Local = {
  mixins: [mixin],
  computed: {
    tabNavigation() {
      return null
    }
  },
  render: Host.render,
  methods: { reloadTable() {}, handleDetailDeleteSuccess() {}, handleDrawerSubmitSuccess() {} }
}

for (const action of ['create', 'update', 'clone']) {
  test(`asset ${action} waits for the selected category drawer prop`, async () => {
    const BaseList = await load('views/assets/Asset/AssetList/components/BaseList.vue', {
      ListTable: {},
      AssetBulkUpdateDialog: {},
      PlatformDialog: {},
      GatewayDialog: {},
      AccountDiscoverDialog: {},
      AccountCreateUpdate: {},
      mapState: () => ({}),
      getSelectedAssetNodeId: () => 'selected-node'
    })
    const editors = {
      host: markRaw({ render: () => null }),
      database: markRaw({ render: () => null })
    }
    const AssetList = {
      inheritAttrs: false,
      data() {
        return { createDrawer: '', drawer: editors, showPlatform: true }
      },
      methods: {
        createAsset: BaseList.methods.createAsset,
        updateOrCloneAsset: BaseList.methods.updateOrCloneAsset
      },
      render() {
        return h(Local, { ref: 'ListTable', createDrawer: this.createDrawer })
      }
    }
    const f = await fixture('/assets?tab=all', AssetList)
    try {
      for (const category of ['host', 'database']) {
        const platform = {
          id: `${category}-platform`,
          category: { value: category },
          type: { value: category }
        }
        if (action === 'create') {
          await f.vm.createAsset(platform)
        } else {
          await f.vm.updateOrCloneAsset({ ...platform, id: `${category}-asset`, platform }, action)
        }
        await flush()
        const drawer = f.vm.$refs.ListTable
        assert.equal(drawer.drawerVisible, true)
        assert.equal(toRaw(drawer.drawerComponent), editors[category])
        assert.equal(drawer.drawerContext.action, action)
        assert.equal(drawer.drawerContext.query.platform, platform.id)
        assert.equal(drawer.drawerContext.query.category, category)
        if (action === 'create') {
          assert.equal(drawer.drawerContext.query.node_id, 'selected-node')
        } else {
          assert.equal(drawer.drawerContext.id, `${category}-asset`)
        }
        drawer.handleDrawerRequestClose()
        await flush()
      }
    } finally {
      f.app.unmount()
    }
  })
}

test('workspace create and clone drawers use the selected component title', async () => {
  const cases = [
    ['Template/Adhoc', 'ScriptCreate'],
    ['Template/Playbook', 'PlaybookProjectCreate'],
    ['Inventory/InventoryList', 'OpsInventory.Create'],
    ['Credential/CredentialList', 'OpsCredential.Create']
  ]
  for (const [path, title] of cases) {
    const { descriptor } = parse(await source(`views/ops/${path}.vue`))
    const { code } = compile(descriptor.template.content, { mode: 'function', prefixIdentifiers: true })
    const app = Vue.createSSRApp({
      components: {
        GenericListTable: {
          mixins: [mixin],
          render() {
            return h('h2', ['create', 'clone'].map(action => this.getActionDrawerTitle({ action })).join('|'))
          }
        },
        UploadDialog: {}, LibraryItemDialog: {}
      },
      render: new Function('Vue', code)(Vue),
      setup: () => ({
        createDrawer: {}, detailDrawer: {}, headerActions: {}, tableConfig: {},
        publishing: null, uploadDialogVisible: false
      })
    })
    app.config.globalProperties.$t = key => key
    app.config.globalProperties.$route = { meta: { title: 'OpsJobConsole.Resources' } }
    assert.ok((await renderToString(app)).includes(`>${title}|${title}</h2>`), path)
  }
})

test('a 409 reaches the job drawer without replacing the default form error handler', async () => {
  const Form = await load('layout/components/GenericCreateUpdateForm/index.vue', { AutoDataForm: {} })
  const { descriptor } = parse(await source('views/ops/Job/JobUpdateCreate.vue'))
  const render = new Function('Vue', compile(descriptor.template.content).code)({
    ...Vue, resolveComponent: () => ({})
  })
  const received = []
  const page = render({
    $data: {}, $attrs: {}, ready: true, editing: true, instantTask: false, $t: key => key,
    onSaveConflict: data => received.push(data), openExecutionLog() {}
  }, []).children[0]
  assert.equal(page.props.onPerformError, undefined)
  const data = { code: 'job_draft_conflict' }
  Form.props.onPerformError.default.call({
    $emit(event, payload) {
      if (event === 'submitConflict') page.props.onSubmitConflict(payload)
    }
  }, { response: { status: 409, data } })
  assert.deepEqual(received, [data])
})

test('a job drawer only loses unsaved edits when the user explicitly discards them', async () => {
  const Form = await load('layout/components/GenericCreateUpdateForm/index.vue', {
    AutoDataForm: {},
    _: lodash
  })
  const Page = await load('layout/components/GenericCreateUpdatePage/index.vue', {
    IBox: {},
    Page: {},
    pagePresentation: {},
    GenericCreateUpdateForm: Form
  })
  const values = { name: 'echo', project_module: 'auto', detected_module: '' }
  const form = {
    ...Form.methods,
    $refs: { form: { dataForm: { getFormValue: () => values } } }
  }
  form.handleFormReady(values)
  values.detected_module = 'shell'
  assert.equal(form.hasUnsavedChanges(), true)
  const job = await load('views/ops/Job/JobUpdateCreate.vue', {
    GenericCreateUpdatePage: {}, EditPresence: {}
  })
  const editor = {
    ...job.methods,
    $t: (key) => key,
    $refs: { form: { ...Page.methods, $refs: { createUpdateForm: form } } }
  }
  let closed = 0
  const drawer = { $refs: { dynamicComponent: editor }, $emit() {} }
  const close = () => Drawer.methods.handleClose.call(drawer, () => closed++)
  await close()
  assert.equal(closed, 1)

  values.project_module = 'python'
  for (const action of ['confirm', 'close', 'cancel']) {
    let options
    editor.$confirm = async (message, title, buttons) => {
      options = buttons
      if (action !== 'confirm') throw action
    }
    await close()
    assert.equal(options.distinguishCancelAndClose, true)
    assert.equal(options.confirmButtonText, 'SettingsForm.ContinueEditing')
    assert.equal(options.cancelButtonText, 'SettingsForm.DiscardChanges')
    assert.equal(closed, action === 'cancel' ? 2 : 1)
  }
})

test('job creation uses local drawer defaults once and preserves background filters', async () => {
  const form = await load('views/ops/Job/JobUpdateCreate.vue', {
    GenericCreateUpdatePage: {}, EditPresence: {}, VariableHelpDialog: {}
  })
  const script = parse(await source('views/ops/Job/index.vue')).descriptor.script.content
  const methods = new Function('return {' + script.slice(script.lastIndexOf('  methods: {')))().methods
  const f = await fixture('/other', Local)
  try {
    const vm = {
      ...methods, $refs: { list: f.vm }, scheduled: true,
      $store: { getters: { 'opsWorkspace/perms': { edit: true } } },
      $router: { options: f.router.options, hasRoute: name => name === 'JobCreate' }
    }
    const url = '/assets?type=filter&tab=all'
    await f.router.push({
      path: '/assets', query: { type: 'filter', tab: 'all' },
      state: { createJobType: 'playbook', existing: 'kept' }
    })
    vm.openRequestedCreate()
    vm.openRequestedCreate()
    await flush()
    assert.equal(f.vm.drawerGeneration, 1)
    assert.equal(f.router.options.history.state.existing, 'kept')
    assert.equal(f.router.options.history.state.createJobType, null)
    for (const type of ['playbook', 'adhoc']) {
      if (type === 'adhoc') {
        vm.scheduled = false
        vm.openCreate(type)
        await flush()
      }
      const { action, vm: editor } = f.captures.at(-1)
      assert.equal(action, 'create')
      const initial = { type: 'adhoc', is_periodic: false, execution_source: 'inline' }
      await form.mounted.call({ $context: editor.$context, $route: editor.$route, initial })
      assert.equal(initial.type, type)
      assert.equal(initial.execution_source, type === 'playbook' ? 'project' : 'inline')
      assert.equal(initial.is_periodic, vm.scheduled)
      assert.deepEqual(f.router.currentRoute.value.query, { type: 'filter', tab: 'all' })
      f.vm.handleDrawerRequestClose()
      await flush()
      assert.equal(f.router.currentRoute.value.fullPath, url)
      assert.equal(f.store.getters.inDrawer, false)
    }
  } finally {
    f.app.unmount()
  }
})

test('first close cleans stack and route; reopening the same editor reads the new object', async () => {
  const f = await fixture('/assets?tab=all', Local)
  f.vm.onUpdate({ row: { id: 'A' } })
  await flush()
  assert.equal(f.captures.at(-1).id, 'A')
  f.vm.handleDrawerRequestClose()
  await flush()
  assert.equal(f.store.getters.inDrawer, false)
  assert.equal(f.store.state.common.drawerStack.length, 0)
  assert.equal(f.router.currentRoute.value.params.id, undefined)
  assert.equal(f.vm.drawerComponent, null)
  f.vm.onUpdate({ row: { id: 'B' } })
  await flush()
  assert.equal(f.captures.at(-1).id, 'B')
  // Switching record without closing must remount even if its component is identical.
  f.vm.onUpdate({ row: { id: 'C' } })
  await flush()
  assert.deepEqual(
    f.captures.map((item) => item.id),
    ['A', 'B', 'C']
  )
  assert.equal(f.store.state.common.drawerStack.length, 1)
  f.app.unmount()
})

test('provided context stays reactive when its object is replaced', async () => {
  const f = await fixture('/assets?tab=all', Local)
  f.vm.onUpdate({ row: { id: 'A' } })
  await flush()
  const child = f.captures.at(-1).vm
  f.vm.drawerContext = { ...f.vm.drawerContext, id: 'B', params: { id: 'B' } }
  await flush()
  assert.equal(child.$context.get('id'), 'B')
  f.app.unmount()
})

test('legacy cleanup never overwrites the destination route or the background tab', async () => {
  const f = await fixture('/assets?tab=all', Local)
  f.vm.onUpdate({ row: { id: 'A' }, query: { tab: 'Account', type: 'host' } })
  await flush()
  assert.equal(f.router.currentRoute.value.query.tab, 'all')
  await f.router.push('/other?type=database')
  f.vm.handleDrawerRequestClose()
  await flush()
  assert.equal(f.router.currentRoute.value.query.type, 'database')
  assert.deepEqual(f.router.currentRoute.value.params, {})
  f.app.unmount()
})

test('clicking a list detail and switching its tab leave the URL unchanged', async () => {
  const ListPage = await load('components/Table/DrawerListTable/index.vue', {
    ListTable: {},
    Drawer,
    drawerPageMixin: mixin,
    setUrlParam() {},
    eventBus: { on() {}, off() {} }
  })
  const f = await fixture('/assets?tab=all&scope=background', Local)
  const before = f.router.currentRoute.value.fullPath
  ListPage.methods.onDetail.call(f.vm, {
    row: { id: 'A', name: 'Alpha' },
    col: {},
    cellValue: 'Alpha',
    detailRoute: { name: 'AssetDetail', params: { id: 'A' }, query: { tab: 'Account' } }
  })
  await flush()
  assert.equal(f.vm.drawerVisible, true)
  assert.equal(f.captures.at(-1).id, 'A')
  assert.equal(f.captures.at(-1).vm.active, 'Account')
  assert.equal(f.router.currentRoute.value.fullPath, before)
  f.captures.at(-1).vm.$refs.tabs.iActiveMenu = 'Basic'
  await flush()
  assert.equal(f.router.currentRoute.value.fullPath, before)
  f.vm.handleDrawerRequestClose()
  await flush()
  assert.equal(f.router.currentRoute.value.fullPath, before)
  f.app.unmount()
})

test('clicking a card detail opens its local drawer without navigating', async () => {
  const CardTable = await load('components/Table/CardTable/index.vue', {
    mapGetters,
    Pagination: {},
    TableAction: {},
    IBox: {},
    Panel: {},
    Drawer,
    eventBus: { on() {}, off() {} }
  })
  const actions = []
  const vm = {
    detailDrawer: {},
    drawerToken: Symbol('card-drawer'),
    detailDrawerVisible: false,
    isDisabled: () => false,
    $t: (value) => value,
    $store: { dispatch: (...args) => actions.push(args) }
  }
  await CardTable.methods.onView.call(vm, { id: 'A', name: 'Alpha' })
  assert.equal(vm.detailDrawerVisible, true)
  assert.equal(vm.detailContext.id, 'A')
  assert.equal(actions[0][0], 'common/setDrawerActionMeta')
})

test('an explicit link, tab switch, back and forward preserve list state and drawer identity', async () => {
  const f = await fixture('/assets?tab=all&oid=org-1')
  const background = getRouteCacheKey(f.router.currentRoute.value, 'org-1')
  await f.router.push('/assets?tab=all&drawer=AssetDetail&drawerId=A&drawerTab=Account')
  await flush()
  assert.equal(f.vm.drawerVisible, true)
  assert.equal(f.captures.at(-1).id, 'A')
  assert.equal(f.captures.at(-1).vm.active, 'Account')
  assert.equal(f.router.currentRoute.value.query.tab, 'all')
  assert.equal(f.router.currentRoute.value.query.oid, undefined)
  assert.equal(readDrawerRoute(f.router, f.router.currentRoute.value).location.query.oid, undefined)
  assert.equal(getRouteCacheKey(f.router.currentRoute.value, 'org-1'), background)
  f.captures.at(-1).vm.$refs.tabs.iActiveMenu = 'Basic'
  await flush()
  assert.equal(f.router.currentRoute.value.query.drawerTab, 'Basic')
  assert.equal(f.captures.length, 1)
  f.router.back()
  await flush()
  assert.equal(f.vm.drawerVisible, false)
  assert.equal(f.store.getters.inDrawer, false)
  f.router.forward()
  await flush()
  assert.equal(f.vm.drawerVisible, true)
  assert.equal(f.captures.at(-1).vm.active, 'Basic')
  f.app.unmount()
})

test('a pasted link opens without a list row and closes onto its background', async () => {
  const f = await fixture('/assets?tab=all&drawer=AssetDetail&drawerId=B&drawerTab=Account')
  assert.equal(f.captures.at(-1).id, 'B')
  assert.equal(f.captures.at(-1).vm.active, 'Account')
  f.vm.handleDrawerRequestClose()
  await flush()
  assert.equal(f.router.currentRoute.value.path, '/assets')
  assert.equal(f.router.currentRoute.value.query.drawer, undefined)
  assert.equal(f.router.currentRoute.value.query.tab, 'all')
  assert.equal(f.store.getters.inDrawer, false)
  f.app.unmount()
})

test('hidden, disabled and unknown tabs fall back and normalize the share URL', async () => {
  for (const tab of ['Hidden', 'Disabled', 'Missing']) {
    const f = await fixture(`/assets?tab=all&drawer=AssetDetail&drawerId=A&drawerTab=${tab}`)
    assert.equal(f.captures.at(-1).vm.active, 'Basic')
    assert.equal(f.router.currentRoute.value.query.drawerTab, 'Basic')
    assert.equal(f.router.currentRoute.value.query.tab, 'all')
    f.app.unmount()
  }
})

test('detail to edit keeps the correct action/id and clears everything on successful submit', async () => {
  const f = await fixture('/assets?drawer=AssetDetail&drawerId=A')
  f.vm.handleDrawerRequestUpdate({
    row: { id: 'A' },
    route: { name: 'AssetUpdate', params: { id: 'A' } }
  })
  await flush()
  assert.equal(f.captures.at(-1).action, 'update')
  assert.equal(f.captures.at(-1).id, 'A')
  await f.store.dispatch('common/finishDrawerActionMeta', { action: 'update', row: { id: 'A' } })
  await flush()
  assert.equal(f.router.currentRoute.value.query.drawer, undefined)
  assert.equal(f.store.state.common.drawerStack.length, 0)
  f.app.unmount()
})

test('detail deep links show ticket titles and preserve the resource-name fallback', async () => {
  const f = await fixture('/assets?drawer=AssetDetail&drawerId=A')
  try {
    const loaded = f.vm.drawerContext.handlers.loaded
    loaded({ id: 'A', title: '下载应用日志' })
    assert.equal(f.vm.drawerTitle, '下载应用日志')
    loaded({ id: 'A', name: 'Production host' })
    assert.equal(f.vm.drawerTitle, 'AssetDetail: Production host')
    loaded({ id: 'A', title: '' })
    assert.equal(f.vm.drawerTitle, 'AssetDetail: A')
  } finally {
    f.app.unmount()
  }
})

test('changing URL record replaces content and stale responses cannot change the new title', async () => {
  const f = await fixture('/assets?drawer=AssetDetail&drawerId=A')
  const loadedA = f.vm.drawerContext.handlers.loaded
  await f.router.push('/assets?drawer=AssetDetail&drawerId=B')
  await flush()
  assert.equal(f.captures.at(-1).id, 'B')
  const title = f.vm.drawerTitle
  loadedA({ name: 'stale A' })
  assert.equal(f.vm.drawerTitle, title)
  f.app.unmount()
})

test('malformed, missing and non-detail routes never mount URL-selected components', async () => {
  const f = await fixture()
  for (const query of [
    { drawer: 'AssetUpdate', drawerId: 'A' },
    { drawer: 'MissingDetail', drawerId: 'A' },
    { drawer: 'AssetDetail', drawerId: ['A', 'B'] },
    { drawer: 'AssetDetail', drawerId: 'A', drawerQuery: '{' }
  ]) {
    assert.equal(readDrawerRoute(f.router, { query }).invalid, true)
  }
  assert.equal(readDrawerRoute(f.router, { query: {} }), null)
  f.app.unmount()
})

test('resource-specific query values round trip separately from the background query', async () => {
  const f = await fixture('/assets?tab=all&scope=background')
  await f.router.push(
    `/assets?tab=all&scope=background&drawer=AssetDetail&drawerId=A&drawerTab=Account&drawerQuery=${encodeURIComponent(JSON.stringify({ scope: 'org' }))}`
  )
  await flush()
  const route = f.router.currentRoute.value
  assert.equal(route.query.scope, 'background')
  assert.equal(readDrawerRoute(f.router, route).location.query.scope, 'org')
  assert.equal(f.vm.drawerContext.query.scope, 'org')
  f.app.unmount()
})

test('closing an explicit link removes only drawer parameters', () => {
  let replaced
  const router = {
    currentRoute: {
      value: { path: '/assets', query: { tab: 'all', drawer: 'AssetDetail', drawerId: 'A' } }
    },
    replace(location) {
      replaced = location
    }
  }
  closeDetailDrawer(router)
  assert.deepEqual(replaced, { path: '/assets', hash: undefined, query: { tab: 'all' } })
})

test('background pages never inherit a foreground drawer action', async () => {
  const runtime = await import(
    `data:text/javascript;base64,${Buffer.from(await source('libs/context/runtime.js')).toString('base64')}`
  )
  const f = await fixture('/assets?drawer=AssetDetail&drawerId=A')
  assert.deepEqual(await runtime.getRuntimeActionMeta(f.vm), {})
  assert.equal((await runtime.getRuntimeActionMeta(f.captures.at(-1).vm)).id, 'A')
  f.app.unmount()
})

test('nested local drawers keep their parent context and close only their own stack entry', async () => {
  const f = await fixture('/assets?tab=all&drawer=AssetDetail&drawerId=A&drawerTab=Account')
  const parent = f.captures.at(-1).vm
  parent.nested = true
  await flush()
  const nested = parent.$refs.nested
  nested.onUpdate({ row: { id: 'B' } })
  await flush()
  assert.equal(f.store.state.common.drawerStack.length, 2)
  assert.equal(parent.$context.get('id'), 'A')
  assert.equal(f.captures.at(-1).id, 'B')
  nested.handleDrawerRequestClose()
  await flush()
  assert.equal(f.store.state.common.drawerStack.length, 1)
  assert.equal(f.store.state.common.drawerActionMeta.id, 'A')
  assert.equal(f.vm.drawerVisible, true)
  assert.equal(f.router.currentRoute.value.query.drawerTab, 'Account')
  f.app.unmount()
})

test('URL extras cannot override the detail identity or runtime action', async () => {
  const f = await fixture()
  const route = readDrawerRoute(f.router, {
    query: {
      drawer: 'AssetDetail',
      drawerId: 'A',
      drawerQuery: JSON.stringify({ id: 'B', action: 'update', handlers: 'invalid', scope: 'org' })
    }
  })
  assert.deepEqual(route.location.params, { id: 'A' })
  assert.deepEqual(route.location.query, { scope: 'org' })
  f.app.unmount()
})

test('a custom page back action works with short history while dashboards remain disabled', async () => {
  const calls = []
  const history = { length: 2, back: () => calls.push('history') }
  const Page = await load('layout/components/Page/index.vue', {
    pageContentLayout,
    PageHeading: {},
    PageContent: {},
    EnterpriseUpgradeMask: {},
    UserConfirmDialog: {},
    isSubPageRoute: () => true,
    PAGE_HEADING_HIDDEN: Symbol('pageHeadingHidden'),
    unref,
    window: { history }
  })
  const vm = { $route: { path: '/tickets/tickets/create' }, goBack: Page.props.goBack.default }
  const canGoBack = () => Page.computed.canGoBack.call(vm)
  assert.equal(canGoBack(), false)
  history.length = 3
  assert.equal(canGoBack(), true)
  Page.methods.handleGoBack.call(vm)
  vm.goBack = () => calls.push('custom')
  for (const length of [1, 2]) {
    history.length = length
    assert.equal(canGoBack(), true)
    Page.methods.handleGoBack.call(vm)
  }
  assert.deepEqual(calls, ['history', 'custom', 'custom'])
  vm.$route.path = '/console/dashboard'
  assert.equal(Page.computed.isDashboard.call(vm), true)
})

async function loadDetailPage() {
  const runtime = await import(
    `data:text/javascript;base64,${Buffer.from(await source('libs/context/runtime.js')).toString('base64')}`
  )
  const pagePresentation = await load('layout/components/pagePresentation.js', {
    unref,
    DRAWER_RUNTIME_CONTEXT
  })
  const DetailPage = await load('layout/components/GenericDetailPage/index.vue', {
    TabPage,
    flashErrorMsg() {},
    getApiPath: (_vm, id) => `/objects/${id}/`,
    ActionsGroup: {},
    DetailHeading: {},
    detailMenuIcon,
    toSentenceCase: (value) => value,
    getRuntimeActionMeta: runtime.getRuntimeActionMeta,
    getRuntimeRoute: runtime.getRuntimeRoute,
    DRAWER_HEADER_CONTEXT,
    unref,
    mapGetters,
    pagePresentation,
    _: lodash
  })
  return { DetailPage, pagePresentation }
}

test('asset drawers expose edit and delete using asset permissions even over another resource', async () => {
  const { DetailPage } = await loadDetailPage()
  let detail
  DetailPage.render = function () {
    detail = this
    return null
  }
  const path = 'views/assets/Asset/AssetDetail/index.vue'
  const AssetDetail = await load(path, {
    GenericDetailPage: DetailPage,
    TabPage,
    Detail: {},
    Account: {},
    PermUserList: {},
    AssetSession: {},
    AssetCommand: {},
    _: lodash,
    buildAssetHeading: () => null,
    publishAssetPageContext() {},
    clearAssetPageContext() {}
  })
  const { code } = compile(parse(await source(path)).descriptor.template.content, {
    mode: 'function',
    prefixIdentifiers: true
  })
  AssetDetail.render = new Function('Vue', code)(Vue)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/accounts', name: 'AccountList', component: {} }]
  })
  await router.push('/accounts')
  const app = renderer().createApp(Drawer, {
    visible: true,
    component: AssetDetail,
    componentProps: { drawerContext: { isDrawer: true, action: 'detail', id: 'A' } }
  })
  const permissions = new Set(['assets.change_asset', 'assets.delete_asset'])
  app.use(createStore({ getters: { inDrawer: () => true, currentOrgIsRoot: () => false } }))
  app.use(router)
  app.use(createContextService({ router }))
  Object.assign(app.config.globalProperties, {
    $t: (key) => key,
    $hasCurrentResAction: () => false,
    $hasPerm: (perm) => permissions.has(perm),
    $axios: { get: async () => ({ id: 'A', name: 'web-01' }) }
  })
  app.mount({ children: [] })
  await flush()
  assert.equal(detail.inDrawerHeader, true)
  assert.equal(detail.hasRightSide, true)
  const actions = () =>
    detail.primaryActions.map((a) => [a.name, a.iconOnly, lodash.result(a, 'can')])
  assert.deepEqual(actions(), [
    ['update', true, true],
    ['delete', true, true]
  ])
  permissions.delete('assets.delete_asset')
  assert.deepEqual(actions(), [
    ['update', true, true],
    ['delete', true, false]
  ])
  app.unmount()
})

test('detail and form pages use their entry context for presentation on first render', async () => {
  const { DetailPage, pagePresentation } = await loadDetailPage()
  const FormPage = await load('layout/components/GenericCreateUpdatePage/index.vue', {
    IBox: {},
    Page: {},
    pagePresentation,
    GenericCreateUpdateForm: {}
  })
  DetailPage.render = function () {
    return h('div', { 'data-mode': this.presentationMode, 'data-title': this.detailTitle })
  }
  FormPage.render = function () {
    return h('div', {
      'data-mode': this.presentationMode,
      'data-hide-heading': this.pageAttrs.hideHeading
    })
  }
  const requests = []
  let overlay
  const Overlay = {
    mounted() {
      overlay = this
    },
    render() {
      return h('div', [
        h(DetailPage, {
          ref: 'detail',
          object: { name: 'Drawer object' },
          url: '/objects',
          extraActions: [{ name: 'log', title: 'Log' }]
        }),
        h(FormPage, { ref: 'form', title: 'Edit' })
      ])
    }
  }
  const Root = {
    render() {
      return h('div', [
        h(DetailPage, { ref: 'detail', object: { name: 'Page object' }, url: '/objects' }),
        h(FormPage, { ref: 'form', title: 'Edit' }),
        h(Drawer, {
          visible: true,
          component: Overlay,
          componentProps: { drawerContext: { isDrawer: true, action: 'detail', id: 'B' } }
        })
      ])
    }
  }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/objects/:id', name: 'ObjectDetail', component: Root }]
  })
  await router.push('/objects/A')
  const app = renderer().createApp(Root)
  app.use(createStore({ getters: { currentOrgIsRoot: () => false } }))
  app.use(router)
  app.use(createContextService({ router }))
  app.config.globalProperties.$hasCurrentResAction = () => true
  app.config.globalProperties.$t = (value) => value
  app.config.globalProperties.$axios = {
    get: async (url) => {
      requests.push(url)
      return {}
    }
  }
  const vm = app.mount({ children: [] })
  await flush()

  assert.equal(vm.$refs.detail.presentationMode, 'page')
  assert.equal(vm.$refs.detail.drawer, false)
  assert.equal(vm.$refs.detail.detailTitle, 'Page object')
  assert.equal(vm.$refs.form.pageAttrs.hideHeading, false)
  assert.equal(overlay.$refs.detail.presentationMode, 'drawer')
  assert.equal(overlay.$refs.detail.drawer, true)
  assert.equal(overlay.$refs.detail.detailTitle, 'Drawer object')
  assert.equal(overlay.$refs.form.pageAttrs.hideHeading, true)
  assert.deepEqual(
    vm.$refs.detail.primaryActions.map((a) => [a.name, a.iconOnly]),
    [
      ['update', true],
      ['delete', true]
    ]
  )
  assert.deepEqual(vm.$refs.detail.secondaryActions, [])
  assert.equal(vm.$refs.detail.actionsSlot, 'headingActions')
  assert.equal(overlay.$refs.detail.actionsSlot, 'headingActions')
  assert.deepEqual(
    overlay.$refs.detail.primaryActions.map((a) => a.name),
    ['update']
  )
  assert.deepEqual(
    overlay.$refs.detail.secondaryActions.map((a) => a.name),
    ['delete', 'log']
  )
  assert.deepEqual(requests.sort(), ['/objects/A/', '/objects/B/'])
  app.unmount()
})

test('detail actions appear once, beside visible tabs or in the page or drawer heading', async () => {
  async function template(name) {
    const file = await source(`layout/components/${name}/index.vue`)
    const { code } = compile(parse(file).descriptor.template.content, {
      mode: 'function',
      prefixIdentifiers: true
    })
    return new Function('Vue', code)(Vue)
  }
  const tabs = {
    ...TabPage,
    render: await template('TabPage'),
    components: {
      Page: {
        props: ['hideHeading'],
        render() {
          return h('main', [
            !this.hideHeading && h('header', this.$slots.headingRightSide?.()),
            this.$slots.default()
          ])
        }
      },
      TabView: () => h('div')
    }
  }
  const render = await template('GenericDetailPage')
  for (const drawer of [false, true]) {
    for (const hasTabs of [false, true]) {
      const detail = {
        render,
        components: {
          TabPage: tabs,
          DetailHeading: () => h('strong', 'Object'),
          ActionsGroup: () => h('button', 'Edit')
        },
        setup: () => ({
          drawer,
          inDrawerHeader: drawer,
          drawerHeader: { targetId: 'drawer-heading' },
          detailTitle: 'Object',
          title: '',
          headingTitle: 'Object',
          drawerHeadingTitle: 'Object',
          loadedHeading: {},
          iActiveMenu: 'basic',
          handleTabClick() {},
          iSubmenu: [{ name: 'basic' }, { name: 'activity', hidden: () => !hasTabs }],
          loading: false,
          loadError: '',
          hasRightSide: true,
          hasPageActions: true,
          actionsSlot: 'headingActions',
          primaryActions: [],
          secondaryActions: [],
          moreActionBtn: {}
        })
      }
      const app = Vue.createSSRApp(detail)
      app.config.globalProperties.$route = { path: '/objects/A', query: {} }
      for (const name of [
        'ElTabs',
        'ElTabPane',
        'ElTooltip',
        'ElButton',
        'ElIcon',
        'InfoFilled',
        'ElAlert',
        'ElResult'
      ]) {
        app.component(name, () => h('div'))
      }
      app.directive('sanitize', {})
      const context = {}
      const html = await renderToString(app, context)
      const heading = context.teleports?.['#drawer-heading'] || ''
      assert.equal((html + heading).split('Edit').length - 1, 1)
      assert.equal(html.includes('tab-page-submenu-right'), hasTabs)
      assert.equal(heading.includes('Edit'), drawer && !hasTabs)
      assert.equal(/<header>.*Edit.*<\/header>/.test(html), !drawer && !hasTabs)
    }
  }
})

test('detail pages and named drawers reuse the selected menu or default list icon', () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/settings',
        meta: { icon: 'nav-setting' },
        children: [
          {
            path: 'apps',
            children: [
              { path: '', component: {}, meta: { icon: 'nav-grid' } },
              { path: ':id', name: 'AppDetail', component: {} }
            ]
          },
          { path: 'templates', component: {}, meta: { icon: 'nav-template' } },
          {
            path: 'scripts/:id',
            name: 'ScriptDetail',
            component: {},
            meta: { activeMenu: '/settings/templates' }
          }
        ]
      }
    ]
  })
  for (const [name, icon] of [
    ['AppDetail', 'nav-grid'],
    ['ScriptDetail', 'nav-template']
  ]) {
    assert.equal(detailMenuIcon(router, { name }, '1'), icon)
    assert.equal(detailMenuIcon(router, router.resolve({ name, params: { id: '1' } })), icon)
  }
  assert.equal(detailMenuIcon(router, { name: 'UnavailableDetail' }, '1'), '')
})

test('unavailable pages render the upgrade notice without mounting their data views', async () => {
  const file = await source('layout/components/Page/index.vue')
  const { code } = compile(parse(file).descriptor.template.content, {
    mode: 'function',
    prefixIdentifiers: true
  })
  const Page = {
    props: ['disabled'],
    render: new Function('Vue', code)(Vue),
    setup: () => ({
      noTitle: false,
      pageContentCentered: false,
      showHeading: false,
      iHelpMessage: ''
    }),
    components: {
      PageContent: (_, { slots }) => h('main', slots.default()),
      EnterpriseUpgradeMask: () => h('aside', 'Upgrade'),
      UserConfirmDialog: () => null,
      PageHeading: () => null
    }
  }
  for (const disabled of [true, false]) {
    let renders = 0
    const app = Vue.createSSRApp({
      render: () =>
        h(Page, { disabled }, () => {
          renders++
          return h('table')
        })
    })
    for (const name of ['ElButton', 'ElTooltip', 'ElIcon', 'InfoFilled', 'ElAlert', 'SvgIcon']) {
      app.component(name, () => null)
    }
    app.directive('sanitize', {})
    const html = await renderToString(app)
    assert.equal(html.includes('Upgrade'), disabled)
    assert.equal(renders, disabled ? 0 : 1)
    assert.equal(
      TabPage.computed.showTabNavigation.call({ disabled, tabIndices: [{}, {}] }),
      !disabled
    )
  }
})

test('relation panels keep pending choices on failure and ignore repeated submissions', async () => {
  const card = await load('components/Cards/RelationCard/index.vue', {
    Select2: {},
    ActionPanel: {},
    mapGetters
  })
  let requests = 0
  let request = Promise.withResolvers()
  const view = {
    ...card.methods,
    select2: { value: ['group-1'] },
    $refs: { select2: { clearSelected() {} } },
    disabled: () => false,
    get iDisabled() {
      return card.computed.iDisabled.call(this)
    },
    performAdd() {
      requests++
      return request.promise
    },
    onAddSuccess() {}
  }
  const count = () => card.computed.selectionCount.call(view)
  const first = view.addObjects()
  await view.addObjects()
  assert.equal(requests, 1)
  request.reject(new Error('failed'))
  await assert.rejects(first, /failed/)
  assert.equal(count(), 1)
  assert.equal(view.submitLoading, false)

  request = Promise.withResolvers()
  request.resolve()
  await view.addObjects()
  assert.equal(requests, 2)
  assert.equal(count(), 0)
  await view.addObjects()
  assert.equal(requests, 2)
})

test('asset selection passes relation limits through to the picker dialog', async () => {
  const path = 'components/Apps/AssetSelect/index.vue'
  const canSelect = (row) => row.id !== 'linked'
  const dialog = {
    props: ['canSelect'],
    render() {
      assert.equal(this.canSelect({ id: 'linked' }), false)
      assert.equal(this.canSelect({ id: 'new' }), true)
      return h('aside', 'picker')
    }
  }
  const picker = await load(path, {
    AssetSelectDialog: dialog,
    UserAssetSelectDialog: dialog,
    _: lodash
  })
  const { code } = compile(parse(await source(path)).descriptor.template.content, {
    mode: 'function',
    prefixIdentifiers: true
  })
  picker.render = new Function('Vue', code)(Vue)
  picker.created = function () {
    this.openDialog()
  }
  const app = Vue.createSSRApp(picker, { canSelect })
  app.config.globalProperties.$t = (key) => key
  for (const name of ['ElTag', 'ElIcon', 'Search']) app.component(name, () => null)
  assert.match(await renderToString(app), /picker/)
})

test('narrow detail pages fold panels into a rail that opens one at a time', async () => {
  const width = Vue.ref(1000)
  const TwoCol = await load('layout/components/Page/TwoColPage.vue', {
    computed,
    nextTick,
    provide: Vue.provide,
    ref: Vue.ref,
    shallowReactive: Vue.shallowReactive,
    useContainerWidth: () => width,
    DetailPanelRail: {}
  })
  let layout
  let view
  const app = renderer().createApp({
    setup() {
      view = TwoCol.setup({ relations: false })
      return () =>
        h({
          setup() {
            layout = Vue.inject('detailPanels')
            return () => null
          }
        })
    }
  })
  app.mount({ children: [] })
  const quick = { id: 'quick' }
  const groups = { id: 'groups' }
  layout.add(quick)
  assert.equal(view.rail.value, false)
  width.value = 600
  assert.equal(layout.narrow.value, true)
  assert.equal(view.rail.value, true, 'a lone quick actions panel folds into the rail too')
  layout.add(groups)
  assert.equal(view.rail.value, true)
  assert.deepEqual(
    view.tabs.value.map((panel) => panel.id),
    ['quick', 'groups']
  )
  assert.equal(layout.active.value, null, 'the rail starts folded')
  view.toggle('groups')
  assert.equal(layout.active.value, 'groups')
  view.toggle('quick')
  assert.equal(layout.active.value, 'quick', 'opening a panel folds the other')
  view.toggle('quick')
  assert.equal(layout.active.value, null)
  view.toggle('groups')
  layout.remove(quick)
  assert.equal(view.rail.value, true, 'a lone editor keeps its rail')
  layout.remove(groups)
  assert.equal(layout.active.value, null)
  layout.add(groups)
  width.value = 1000
  assert.equal(view.rail.value, false)
  app.unmount()
})

test('relation tabs keep their editors beside the table down to 680px', async () => {
  const width = Vue.ref(800)
  const TwoCol = await load('layout/components/Page/TwoColPage.vue', {
    computed,
    nextTick,
    provide: Vue.provide,
    ref: Vue.ref,
    shallowReactive: Vue.shallowReactive,
    useContainerWidth: () => width,
    DetailPanelRail: {}
  })
  let layout
  let view
  const app = renderer().createApp({
    setup() {
      view = TwoCol.setup({ relations: true })
      return () =>
        h({
          setup() {
            layout = Vue.inject('detailPanels')
            return () => null
          }
        })
    }
  })
  app.mount({ children: [] })
  layout.add({ id: 'members' })
  for (const [w, side] of [
    [800, true],
    [680, true],
    [679, false],
    [600, false]
  ]) {
    width.value = w
    assert.equal(view.side.value, side, `side layout at ${w}px`)
    assert.equal(view.rail.value, !side, `rail at ${w}px`)
  }
  app.unmount()
})
