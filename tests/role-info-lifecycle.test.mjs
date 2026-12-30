import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { compile } from '@vue/compiler-dom'
import { parse } from '@vue/compiler-sfc'
import _ from 'lodash'
import * as Vue from 'vue'
import { createRenderer, h, KeepAlive, nextTick, ref } from 'vue'
import { createStore, mapGetters } from 'vuex'

async function source(path) {
  return readFile(new URL(`../src/${path}`, import.meta.url), 'utf8')
}

const { omitVueListeners, pickVueListeners } = new Function(
  'defineAsyncComponent',
  'markRaw',
  'store',
  (await source('utils/vue/index.js'))
    .replace(/^import[\s\S]*?from ['"][^'"]+['"]\s*$/gm, '')
    .replaceAll('export function ', 'function ') + '\nreturn { omitVueListeners, pickVueListeners }'
)(Vue.defineAsyncComponent, Vue.markRaw, {})

async function loadComponent(path, dependencies = {}, { compileTemplate = true } = {}) {
  const raw = await source(path)
  const { descriptor } = parse(raw)
  const script = descriptor.script.content
    .replace(/^import[\s\S]*?from ['"][^'"]+['"]\s*$/gm, '')
    .replace(/^import ['"][^'"]+['"]\s*$/gm, '')
    .replace('export default', 'return')
  const component = new Function(...Object.keys(dependencies), script)(
    ...Object.values(dependencies)
  )
  if (compileTemplate && descriptor.template) {
    const { code } = compile(descriptor.template.content, {
      mode: 'function',
      prefixIdentifiers: true
    })
    component.render = new Function('Vue', code)(Vue)
  }
  return component
}

const reports = await source('views/reports/center/permissions.js')
const { auditReportPermissions } = await import(
  `data:text/javascript;base64,${Buffer.from(reports).toString('base64')}`
)

function createMockRenderer() {
  return createRenderer({
    createElement: (tag) => ({ tag, props: {}, children: [] }),
    createText: (text) => ({ text }),
    createComment: (text) => ({ text }),
    setText() {},
    setElementText() {},
    patchProp(el, key, _prev, next) {
      el.props[key] = next
    },
    parentNode: (node) => node.parent,
    nextSibling: () => null,
    insert(node, parent) {
      node.parent = parent
      parent.children.push(node)
    },
    remove(node) {
      const list = node.parent?.children
      const index = list?.indexOf(node)
      if (index >= 0) list.splice(index, 1)
    }
  })
}

async function flush() {
  for (let i = 0; i < 6; i++) {
    await nextTick()
    await new Promise((resolve) => setImmediate(resolve))
  }
}

function buildMockZTree(setting, rawNodes) {
  const nodes = rawNodes.map((item) => ({
    ...item,
    children: [],
    getPath() {
      return [this]
    }
  }))
  const expanded = []
  return {
    setting,
    nodes,
    expanded,
    getNodes: () => nodes,
    transformToArray: (list) => list,
    getCheckedNodes: () => nodes.filter((node) => node.checked),
    checkNode(node, checked) {
      if (node.chkDisabled) return
      node.checked = checked
    },
    expandNode(node) {
      expanded.push(node)
    },
    expandAll() {}
  }
}

async function createFixture({
  keepAlive = true,
  initialRole = { id: 'role-1', scope: { value: 'org' } },
  hasPerm = () => true,
  patchImpl
} = {}) {
  const events = {
    detailMounts: [],
    detailUnmounts: [],
    treeMounts: [],
    treeUnmounts: [],
    treeRequests: [],
    zTreeInits: [],
    zTreeDestroys: [],
    patchRequests: [],
    messages: [],
    errors: []
  }
  const activeTrees = new Map()
  const $stub = Object.assign((el) => ({ el, unbind() {}, bind() {}, css() {}, find: () => [] }), {
    fn: {
      zTree: {
        init($el, setting, nodes) {
          const treeId = $el.el?.props?.id
          const instance = buildMockZTree(setting, nodes)
          activeTrees.set(treeId, instance)
          events.zTreeInits.push({ treeId, treeUrl: setting.treeUrl, instance })
          return instance
        },
        destroy(treeId) {
          events.zTreeDestroys.push(treeId)
          activeTrees.delete(treeId)
        }
      }
    }
  })

  class MockMutationObserver {
    observe() {}
    disconnect() {}
  }

  const ZTree = await loadComponent(
    'components/Tree/DataZTree/components/ZTree/index.vue',
    {
      $: $stub,
      TreePanel: {},
      TreeRootActions: {},
      TreeToolbar: {},
      useTreeLabelScroll: () => ({}),
      useTreeSearchVisibility: () => ({ searchVisible: ref(false), toggleSearchVisibility() {} }),
      axiosRetry: { isNetworkOrIdempotentRequestError: () => false },
      debounce: _.debounce,
      MutationObserver: MockMutationObserver
    },
    { compileTemplate: false }
  )
  const originalZTreeMounted = ZTree.mounted
  const originalZTreeBeforeUnmount = ZTree.beforeUnmount
  ZTree.mounted = function () {
    events.treeMounts.push({ treeId: this.iZTreeID, treeUrl: this.treeSetting.treeUrl })
    return originalZTreeMounted.call(this)
  }
  ZTree.beforeUnmount = function () {
    events.treeUnmounts.push({ treeId: this.iZTreeID, treeUrl: this.treeSetting.treeUrl })
    return originalZTreeBeforeUnmount.call(this)
  }
  ZTree.render = function () {
    return h('div', { class: 'ztree-stub' }, [
      this.$slots['toolbar-prepend']?.(),
      h('ul', { id: this.iZTreeID, ref: 'tree' })
    ])
  }

  const DataZTree = await loadComponent('components/Tree/DataZTree/index.vue', {
    ZTree,
    _
  })

  const AutoDataZTree = await loadComponent('components/Tree/AutoDataZTree/index.vue', {
    h,
    Icon: {},
    $: $stub,
    APP_ENV: 'production',
    withBaseApi: (url) => url,
    getErrorResponseMsg: (err) => String(err),
    getShowCurrentAssetValue: () => '0',
    omitVueListeners,
    pickVueListeners,
    mapGetters,
    DataZTree,
    _
  })

  const AutoDetailCard = {
    name: 'AutoDetailCard',
    props: ['fields', 'object', 'url'],
    mounted() {
      events.detailMounts.push({ url: this.url, id: this.object?.id })
    },
    beforeUnmount() {
      events.detailUnmounts.push({ url: this.url, id: this.object?.id })
    },
    render: () => h('div', { class: 'detail-card-stub' })
  }

  const TwoCol = {
    name: 'TwoCol',
    render() {
      return h('div', { class: 'two-col-stub' }, [this.$slots.default?.(), this.$slots.right?.()])
    }
  }

  const RoleInfo = await loadComponent('views/users/Role/RoleDetail/RoleInfo.vue', {
    AutoDetailCard,
    AutoDataZTree,
    TwoCol,
    _,
    auditReportPermissions
  })

  const RoleUsers = {
    name: 'RoleUsers',
    props: ['object'],
    render: () => h('div', { class: 'role-users-stub' })
  }

  let roleInfoVm = null
  const originalRoleInfoCreated = RoleInfo.created
  RoleInfo.created = function () {
    roleInfoVm = this
    return originalRoleInfoCreated?.call(this)
  }

  let updateButtonProps = null
  const ElButton = {
    name: 'ElButton',
    props: ['disabled', 'size', 'type'],
    emits: ['click'],
    render() {
      updateButtonProps = { disabled: this.disabled }
      return h(
        'button',
        { disabled: this.disabled, onClick: (event) => this.$emit('click', event) },
        this.$slots.default?.()
      )
    }
  }

  const activeTab = ref('RoleInfo')
  const role = ref(initialRole)
  const store = createStore({
    getters: {
      currentOrg: () => ({ id: 'org-1' }),
      currentOrgIsRoot: () => false
    }
  })

  const app = createMockRenderer().createApp({
    render() {
      if (!keepAlive) {
        return h(RoleInfo, { object: role.value })
      }
      return h(KeepAlive, () =>
        h(activeTab.value === 'RoleInfo' ? RoleInfo : RoleUsers, { object: role.value })
      )
    }
  })

  app.use(store)
  app.component('el-button', ElButton)
  app.config.globalProperties.$t = (s) => s
  app.config.globalProperties.$tc = (s) => s
  app.config.globalProperties.$hasPerm = (perm) => hasPerm(perm)
  app.config.globalProperties.$log = {
    debug() {},
    error(err) {
      events.errors.push(err)
    }
  }
  app.config.globalProperties.$message = {
    success(msg) {
      events.messages.push({ type: 'success', msg })
    },
    error(msg) {
      events.messages.push({ type: 'error', msg })
    }
  }
  app.config.globalProperties.$axios = {
    async get(url) {
      events.treeRequests.push(url)
      return [
        { id: 'group-1', title: 'assets', isParent: true, checked: false },
        { id: 'perm-view', title: 'assets.view_asset', isParent: false, checked: true },
        { id: 'perm-platform', title: 'assets.view_platform', isParent: false, checked: false },
        { id: 'perm-audit', title: 'rbac.view_audit', isParent: false, checked: false }
      ]
    },
    async patch(url, data) {
      events.patchRequests.push({ url, data })
      if (patchImpl) return patchImpl(url, data)
      return {}
    }
  }

  app.mount({ children: [] })
  await flush()

  return {
    app,
    activeTab,
    role,
    events,
    get vm() {
      return roleInfoVm
    },
    get ztreeComp() {
      return roleInfoVm?.$refs.tree?.$refs.dataztree?.$refs.ztree
    },
    get buttonDisabled() {
      return updateButtonProps?.disabled
    },
    checkNode(title, checked = true) {
      const ztree = roleInfoVm.getZTree()
      const node = ztree.getNodes().find((item) => item.title === title)
      ztree.checkNode(node, checked)
      ztree.setting.callback.onCheck(null, ztree.setting.treeId, node)
    }
  }
}

test('first mount inside KeepAlive renders tree immediately and fetches permissions once', async () => {
  const f = await createFixture({ keepAlive: true })
  try {
    assert.deepEqual(f.events.detailMounts, [
      { url: '/api/v1/rbac/org-roles/role-1/', id: 'role-1' }
    ])
    assert.equal(f.events.treeMounts.length, 1)
    assert.equal(f.events.treeUnmounts.length, 0)
    assert.deepEqual(f.events.treeRequests, ['/api/v1/rbac/org-roles/role-1/permissions/tree/'])
    assert.equal(f.events.zTreeInits.length, 1)
    assert.equal(f.vm.isDisabled, true)
    assert.equal(f.buttonDisabled, true)
  } finally {
    f.app.unmount()
  }
})

test('direct mount without KeepAlive loads and renders permission tree immediately', async () => {
  const f = await createFixture({ keepAlive: false })
  try {
    assert.equal(f.events.treeMounts.length, 1)
    assert.deepEqual(f.events.treeRequests, ['/api/v1/rbac/org-roles/role-1/permissions/tree/'])
    assert.equal(f.events.zTreeInits.length, 1)
    assert.ok(f.vm.getZTree())
  } finally {
    f.app.unmount()
  }
})

test('switching tabs in KeepAlive keeps zTree intact without duplicate requests and preserves unsaved checks for update', async () => {
  const f = await createFixture({ keepAlive: true })
  try {
    const initialTree = f.vm.getZTree()
    f.checkNode('rbac.view_audit', true)
    await flush()
    assert.equal(f.vm.isDisabled, false)
    assert.equal(f.buttonDisabled, false)

    // Deactivate and reactivate twice (RoleInfo -> RoleUsers -> RoleInfo -> RoleUsers -> RoleInfo)
    for (let i = 0; i < 2; i++) {
      f.activeTab.value = 'RoleUsers'
      await flush()
      f.activeTab.value = 'RoleInfo'
      await flush()
    }

    assert.equal(f.events.treeMounts.length, 1)
    assert.equal(f.events.treeUnmounts.length, 0)
    assert.equal(f.events.zTreeDestroys.length, 0)
    assert.deepEqual(f.events.treeRequests, ['/api/v1/rbac/org-roles/role-1/permissions/tree/'])
    assert.equal(f.vm.getZTree(), initialTree)
    assert.equal(f.vm.isDisabled, false)
    assert.equal(f.buttonDisabled, false)

    // Save preserved permissions after tab return
    f.vm.updatePermissions()
    await flush()
    assert.deepEqual(f.events.patchRequests, [
      {
        url: '/api/v1/rbac/org-roles/role-1/',
        data: { permissions: ['perm-view', 'perm-audit'] }
      }
    ])
    assert.deepEqual(f.events.messages, [{ type: 'success', msg: 'UpdateSuccessMsg' }])
  } finally {
    f.app.unmount()
  }
})

test('manual tree refresh reloads permissions and resets update button disabled state', async () => {
  const f = await createFixture({ keepAlive: true })
  try {
    f.checkNode('rbac.view_audit', true)
    await flush()
    assert.equal(f.vm.isDisabled, false)

    await f.ztreeComp.refresh()
    await flush()

    assert.equal(f.events.treeMounts.length, 1)
    assert.equal(f.events.treeRequests.length, 2)
    assert.equal(f.events.zTreeDestroys.length, 1)
    assert.equal(f.vm.isDisabled, true)
    assert.equal(f.buttonDisabled, true)
  } finally {
    f.app.unmount()
  }
})

test('switching to another role destroys old tree, loads new role tree, and resets update state', async () => {
  const checkedPerms = []
  const f = await createFixture({
    keepAlive: true,
    hasPerm(perm) {
      checkedPerms.push(perm)
      return true
    }
  })
  try {
    const firstTreeId = f.events.treeMounts[0].treeId
    f.checkNode('rbac.view_audit', true)
    await flush()
    assert.equal(f.vm.isDisabled, false)

    // Switch role while active
    f.role.value = { id: 'role-2', scope: { value: 'system' } }
    await flush()

    assert.equal(f.events.treeUnmounts.length, 1)
    assert.equal(f.events.zTreeDestroys[0], firstTreeId)
    assert.equal(f.events.treeMounts.length, 2)
    assert.deepEqual(f.events.treeRequests, [
      '/api/v1/rbac/org-roles/role-1/permissions/tree/',
      '/api/v1/rbac/system-roles/role-2/permissions/tree/'
    ])
    assert.deepEqual(f.events.detailMounts, [
      { url: '/api/v1/rbac/org-roles/role-1/', id: 'role-1' },
      { url: '/api/v1/rbac/system-roles/role-2/', id: 'role-2' }
    ])
    assert.equal(f.vm.isDisabled, true)
    assert.equal(f.buttonDisabled, true)

    // Check and save on new system role (including dependency check & node expand on new zTree)
    f.checkNode('assets.view_asset', true)
    await flush()
    assert.equal(checkedPerms.at(-1), 'rbac.change_systemrole')
    assert.equal(f.vm.isDisabled, false)
    const role2Tree = f.vm.getZTree()
    assert.equal(
      role2Tree.getNodes().find((item) => item.title === 'assets.view_platform').checked,
      true,
      'dependency propagation must operate on the newly mounted role-2 zTree'
    )
    const role2Group = role2Tree.getNodes()[0]
    role2Tree.setting.callback.onClick(null, role2Tree.setting.treeId, role2Group)
    await new Promise((resolve) => setTimeout(resolve, 130))
    assert.deepEqual(role2Tree.expanded, [role2Group])

    f.vm.updatePermissions()
    await flush()
    assert.deepEqual(f.events.patchRequests, [
      {
        url: '/api/v1/rbac/system-roles/role-2/',
        data: { permissions: ['perm-view', 'perm-platform'] }
      }
    ])

    // Switch role while deactivated in KeepAlive, then reactivate
    f.activeTab.value = 'RoleUsers'
    await flush()
    f.role.value = { id: 'role-3', scope: { value: 'org' } }
    await flush()
    f.activeTab.value = 'RoleInfo'
    await flush()

    assert.equal(f.events.treeRequests.at(-1), '/api/v1/rbac/org-roles/role-3/permissions/tree/')
    assert.equal(f.vm.isDisabled, true)
  } finally {
    f.app.unmount()
  }
})

test('empty initial object waits cleanly until role id and scope arrive', async () => {
  const f = await createFixture({ keepAlive: false, initialRole: {} })
  try {
    assert.equal(f.events.detailMounts.length, 0)
    assert.equal(f.events.treeMounts.length, 0)
    assert.equal(f.events.treeRequests.length, 0)

    f.role.value = { id: 'role-async', scope: { value: 'org' } }
    await flush()

    assert.deepEqual(f.events.detailMounts, [
      { url: '/api/v1/rbac/org-roles/role-async/', id: 'role-async' }
    ])
    assert.deepEqual(f.events.treeRequests, ['/api/v1/rbac/org-roles/role-async/permissions/tree/'])
  } finally {
    f.app.unmount()
  }
})

test('permission check guards update button and patch failure reports error', async () => {
  const noPerm = await createFixture({ keepAlive: false, hasPerm: () => false })
  try {
    noPerm.checkNode('rbac.view_audit', true)
    await flush()
    assert.equal(noPerm.vm.isDisabled, true)
    assert.equal(noPerm.buttonDisabled, true)
  } finally {
    noPerm.app.unmount()
  }

  const failing = await createFixture({
    keepAlive: false,
    patchImpl: () => Promise.reject(new Error('save failed'))
  })
  try {
    failing.checkNode('rbac.view_audit', true)
    await flush()
    failing.vm.updatePermissions()
    await flush()
    assert.equal(failing.events.messages.length, 1)
    assert.equal(failing.events.messages[0].type, 'error')
    assert.match(failing.events.messages[0].msg, /UpdateErrorMsg/)
    assert.equal(failing.events.errors.length, 1)
  } finally {
    failing.app.unmount()
  }
})

test('deactivating or unmounting cancels pending debounced node click expansion', async () => {
  const f = await createFixture({ keepAlive: true })
  try {
    const ztree = f.vm.getZTree()
    const node = ztree.nodes[0]
    ztree.setting.callback.onClick(null, ztree.setting.treeId, node)
    f.activeTab.value = 'RoleUsers'
    await flush()
    await new Promise((resolve) => setTimeout(resolve, 140))
    assert.equal(ztree.expanded.length, 0)
  } finally {
    f.app.unmount()
  }
})
