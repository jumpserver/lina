import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'

const source = await readFile(
  new URL('../src/components/Tree/AutoDataZTree/index.vue', import.meta.url),
  'utf8'
)
const { descriptor } = parse(source)
const script = descriptor.script.content
  .replace(/^import[\s\S]*?from ['"][^'"]+['"]\s*$/gm, '')
  .replace('export default', 'return')

const $stub = Object.assign(() => ({ unbind() {} }), {
  each(list, fn) {
    ;(list || []).forEach((item, index) => fn(index, item))
  }
})

const AutoDataZTree = new Function(
  'Icon',
  '$',
  'APP_ENV',
  'withBaseApi',
  'getErrorResponseMsg',
  'getShowCurrentAssetValue',
  'omitVueListeners',
  'pickVueListeners',
  'mapGetters',
  'DataZTree',
  '_',
  script
)(
  {},
  $stub,
  'development',
  (url) => url,
  (err) => err?.message || String(err),
  () => '0',
  (attrs) => attrs,
  () => ({}),
  () => ({}),
  {},
  {
    merge(target, ...sources) {
      return Object.assign(target, ...sources)
    }
  }
)

function createDeferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function createVm(overrides = {}) {
  const calls = {
    confirm: [],
    put: [],
    success: [],
    error: [],
    moveNode: [],
    copyNode: [],
    selectNode: [],
    removeNode: [],
    reAsyncChildNodes: []
  }
  const zTree = {
    setting: { async: { enable: false } },
    moveNode(target, node, moveType, isSilent) {
      calls.moveNode.push({ target, node, moveType, isSilent })
    },
    copyNode(target, node, moveType, isSilent) {
      const cloned = { ...node, tId: `${node.tId}_copy` }
      calls.copyNode.push({ target, node, moveType, isSilent, cloned })
      return cloned
    },
    selectNode(node, addFlag) {
      calls.selectNode.push({ node, addFlag })
    },
    removeNode(node) {
      calls.removeNode.push(node)
    },
    reAsyncChildNodes(node, reloadType, isSilent) {
      calls.reAsyncChildNodes.push({ node, reloadType, isSilent })
    },
    ...(overrides.zTree || {})
  }
  const setting = overrides.setting || {
    nodeUrl: '/api/v1/assets/nodes/',
    treeUrl: '/api/v1/assets/nodes/children/tree/'
  }
  const vm = {
    setting,
    treeSetting: {
      nodeUrl: setting.nodeUrl,
      callback: setting.callback || {}
    },
    $refs: { dataztree: { zTree } },
    $store: { getters: { currentOrg: { id: 'org-1' } } },
    $t(key, params) {
      return params ? `${key}:${JSON.stringify(params)}` : key
    },
    $tc(key) {
      return key
    },
    $confirm(msg, title, options) {
      calls.confirm.push({ msg, title, options })
      return overrides.confirmImpl
        ? overrides.confirmImpl(msg, title, options)
        : Promise.resolve('confirm')
    },
    $axios: {
      put(url, data) {
        calls.put.push({ url, data })
        return overrides.putImpl ? overrides.putImpl(url, data) : Promise.resolve({})
      }
    },
    $message: {
      success(msg) {
        calls.success.push(msg)
      },
      error(msg) {
        calls.error.push(msg)
      }
    },
    ...AutoDataZTree.methods
  }
  Object.assign(vm, AutoDataZTree.data.call(vm))
  Object.defineProperty(vm, 'zTree', {
    get() {
      return this.$refs.dataztree.zTree
    }
  })
  return { vm, calls, zTree }
}

const srcNode = {
  tId: 'tree_2',
  parentTId: 'tree_1',
  name: 'Child A (2)',
  meta: { data: { id: 'node-a' } }
}
const dstNode = {
  tId: 'tree_3',
  parentTId: 'tree_1',
  name: 'Target B (0)',
  isParent: false,
  meta: { data: { id: 'node-b' } }
}

test('AutoDataZTree does not use browser native confirm()', () => {
  assert.doesNotMatch(descriptor.script.content, /(?<![.$])\bconfirm\s*\(/)
  assert.doesNotMatch(descriptor.script.content, /window\.confirm\s*\(/)
})

test('beforeDrop returns false synchronously, opens $confirm, and moves node only after confirm + PUT success', async () => {
  const confirmDeferred = createDeferred()
  const putDeferred = createDeferred()
  const { vm, calls } = createVm({
    confirmImpl: () => confirmDeferred.promise,
    putImpl: () => putDeferred.promise
  })

  const ret = vm.beforeDrop('tree', [srcNode], dstNode, 'inner', false)
  assert.equal(ret, false)
  assert.equal(calls.confirm.length, 1)
  assert.equal(calls.confirm[0].title, 'NodeMoveConfirmTitle')
  assert.equal(calls.confirm[0].msg, 'DropConfirmMsg:{"src":"Child A (2)","dst":"Target B (0)"}')
  assert.equal(calls.confirm[0].options.type, 'info')
  assert.equal(calls.confirm[0].options.confirmButtonText, 'Confirm')
  assert.equal(calls.confirm[0].options.cancelButtonText, 'Cancel')
  assert.equal(calls.put.length, 0)
  assert.equal(calls.moveNode.length, 0)

  // Re-entrant drag while confirm/PUT is pending is ignored
  assert.equal(vm.beforeDrop('tree', [srcNode], dstNode, 'inner', false), false)
  assert.equal(calls.confirm.length, 1)

  confirmDeferred.resolve('confirm')
  await Promise.resolve()
  await Promise.resolve()
  assert.equal(calls.put.length, 1)
  assert.deepEqual(calls.put[0], {
    url: '/api/v1/assets/nodes/node-b/children/add/',
    data: { nodes: ['node-a'] }
  })
  // Node has not moved before PUT resolves
  assert.equal(calls.moveNode.length, 0)

  putDeferred.resolve({})
  await new Promise((r) => setImmediate(r))
  assert.equal(calls.success.length, 1)
  assert.equal(calls.moveNode.length, 1)
  assert.deepEqual(calls.moveNode[0], {
    target: dstNode,
    node: srcNode,
    moveType: 'inner',
    isSilent: false
  })
  assert.deepEqual(calls.selectNode, [{ node: srcNode, addFlag: false }])
})

test('canceling $confirm leaves tree and backend untouched and unlocks subsequent drags', async () => {
  const { vm, calls } = createVm({
    confirmImpl: () => Promise.reject('cancel')
  })

  assert.equal(vm.beforeDrop('tree', [srcNode], dstNode, 'inner', false), false)
  await new Promise((r) => setImmediate(r))

  assert.equal(calls.confirm.length, 1)
  assert.equal(calls.put.length, 0)
  assert.equal(calls.moveNode.length, 0)
  assert.equal(calls.error.length, 0)

  // Can trigger a subsequent drag after cancel
  assert.equal(vm.beforeDrop('tree', [srcNode], dstNode, 'inner', false), false)
  await new Promise((r) => setImmediate(r))
  assert.equal(calls.confirm.length, 2)
})

test('failed PUT shows error toast and does not move node in zTree', async () => {
  const { vm, calls } = createVm({
    putImpl: () => Promise.reject(new Error('Permission denied'))
  })

  assert.equal(vm.beforeDrop('tree', [srcNode], dstNode, 'inner', false), false)
  await new Promise((r) => setImmediate(r))

  assert.equal(calls.put.length, 1)
  assert.equal(calls.moveNode.length, 0)
  assert.equal(calls.success.length, 0)
  assert.deepEqual(calls.error, ['UpdateErrorMsg Permission denied'])
})

test('unloaded async parent uses removeNode + reAsyncChildNodes to avoid duplicate nodes', async () => {
  const asyncTarget = {
    tId: 'tree_9',
    parentTId: 'tree_1',
    name: 'Lazy Parent',
    isParent: true,
    zAsync: false,
    meta: { data: { id: 'node-lazy' } }
  }
  const { vm, calls } = createVm({
    zTree: { setting: { async: { enable: true } } }
  })

  assert.equal(vm.beforeDrop('tree', [srcNode], asyncTarget, 'inner', false), false)
  await new Promise((r) => setImmediate(r))

  assert.equal(calls.moveNode.length, 0)
  assert.deepEqual(calls.removeNode, [srcNode])
  assert.deepEqual(calls.reAsyncChildNodes, [
    { node: asyncTarget, reloadType: 'refresh', isSilent: false }
  ])
})

test('custom setting.callback.onDrop runs after confirmation and preserves moveType order', async () => {
  const customDrops = []
  const node2 = { tId: 'tree_4', parentTId: 'tree_1', name: 'Child B' }
  const { vm, calls } = createVm({
    setting: {
      callback: {
        onDrop(...args) {
          customDrops.push(args)
        }
      }
    }
  })

  assert.equal(vm.beforeDrop('tree', [srcNode, node2], dstNode, 'next', false), false)
  await new Promise((r) => setImmediate(r))

  assert.equal(calls.put.length, 0)
  assert.deepEqual(
    calls.moveNode.map((item) => [item.node.name, item.moveType]),
    [
      ['Child B', 'next'],
      ['Child A (2)', 'next']
    ]
  )
  assert.equal(customDrops.length, 1)
  assert.equal(customDrops[0][1], 'tree')
  assert.equal(customDrops[0][3], dstNode)
  assert.equal(customDrops[0][4], 'next')
})

test('custom setting.callback.onDrop skips premature reAsync and supports isCopy via copyNode', async () => {
  const asyncTarget = {
    tId: 'tree_9',
    parentTId: 'tree_1',
    name: 'Lazy Parent',
    isParent: true,
    zAsync: false,
    meta: { data: { id: 'node-lazy' } }
  }
  const asyncCustomDrops = []
  const { vm: asyncVm, calls: asyncCalls } = createVm({
    zTree: { setting: { async: { enable: true } } },
    setting: {
      callback: {
        onDrop(...args) {
          asyncCustomDrops.push(args)
        }
      }
    }
  })

  assert.equal(asyncVm.beforeDrop('tree', [srcNode], asyncTarget, 'inner', false), false)
  await new Promise((r) => setImmediate(r))

  assert.equal(asyncCalls.removeNode.length, 0)
  assert.equal(asyncCalls.reAsyncChildNodes.length, 0)
  assert.equal(asyncCalls.moveNode.length, 1)
  assert.equal(asyncCustomDrops.length, 1)

  const copyDrops = []
  const node2 = { tId: 'tree_4', parentTId: 'tree_1', name: 'Child B' }
  const { vm: copyVm, calls: copyCalls } = createVm({
    setting: {
      callback: {
        onDrop(...args) {
          copyDrops.push(args)
        }
      }
    }
  })

  assert.equal(copyVm.beforeDrop('tree', [srcNode, node2], dstNode, 'next', true), false)
  await new Promise((r) => setImmediate(r))

  assert.equal(copyCalls.moveNode.length, 0)
  assert.deepEqual(
    copyCalls.copyNode.map((item) => [item.node.name, item.moveType]),
    [
      ['Child B', 'next'],
      ['Child A (2)', 'next']
    ]
  )
  assert.deepEqual(
    copyDrops[0][2].map((n) => n.tId),
    ['tree_2_copy', 'tree_4_copy']
  )
  assert.deepEqual(
    copyCalls.selectNode.map((item) => [item.node.tId, item.addFlag]),
    [
      ['tree_2_copy', false],
      ['tree_4_copy', true]
    ]
  )
})

test('ignores drops without target, onto self, without backend/custom handler, onto own parent, or after unmount', async () => {
  const { vm: noBackendVm, calls: noBackendCalls } = createVm({
    setting: { treeUrl: '/api/v1/rbac/roles/1/permissions/tree/' }
  })
  assert.equal(
    noBackendVm.beforeDrop(
      'tree',
      [{ tId: 'tree_2', name: 'Perm A' }],
      { tId: 'tree_3', name: 'Perm B' },
      'inner'
    ),
    false
  )
  assert.equal(noBackendCalls.confirm.length, 0)

  const { vm: sameParentVm, calls: sameParentCalls } = createVm()
  const parent = { tId: 'tree_1', name: 'Root', meta: { type: 'node', data: { id: 'root-id' } } }
  const descendant = {
    tId: 'tree_99',
    parentTId: 'tree_2',
    name: 'Grandchild',
    meta: { type: 'node', data: { id: 'node-grandchild' } },
    getParentNode: () => srcNode
  }
  const assetLeaf = {
    tId: 'tree_50',
    parentTId: 'tree_1',
    name: 'Server 1',
    meta: { type: 'asset', data: { id: 'asset-1' } }
  }
  assert.equal(sameParentVm.beforeDrop('tree', [srcNode], srcNode, 'inner'), false)
  assert.equal(sameParentVm.beforeDrop('tree', [srcNode], { ...srcNode }, 'inner'), false)
  assert.equal(sameParentVm.beforeDrop('tree', [srcNode], descendant, 'inner'), false)
  assert.equal(sameParentVm.beforeDrop('tree', [srcNode], assetLeaf, 'inner'), false)
  assert.equal(sameParentVm.beforeDrop('tree', [assetLeaf], dstNode, 'inner'), false)
  assert.equal(sameParentVm.beforeDrop('tree', [srcNode], parent, 'prev'), false)
  assert.equal(sameParentVm.beforeDrop('tree', [srcNode], null, 'inner'), false)
  assert.equal(sameParentCalls.confirm.length, 0)

  const confirmDeferred = createDeferred()
  const { vm: unmountVm, calls: unmountCalls } = createVm({
    confirmImpl: () => confirmDeferred.promise
  })
  assert.equal(unmountVm.beforeDrop('tree', [srcNode], dstNode, 'inner'), false)
  AutoDataZTree.beforeUnmount.call(unmountVm)
  confirmDeferred.resolve('confirm')
  await new Promise((r) => setImmediate(r))
  assert.equal(unmountCalls.put.length, 0)
  assert.equal(unmountCalls.moveNode.length, 0)
})
