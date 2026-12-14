import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { compileFunction } from 'node:vm'
import { parse } from '@vue/compiler-sfc'

async function loadComponent(file, dependencies) {
  const source = await readFile(new URL(`../src/${file}`, import.meta.url), 'utf8')
  const script = parse(source)
    .descriptor.script.content.replace(/^import[\s\S]*?from ['"][^'"]+['"]\n/gm, '')
    .replace('export default', 'return')
  return compileFunction(script, Object.keys(dependencies))(...Object.values(dependencies))
}

const assetList = await loadComponent('views/assets/Asset/AssetList/AllList.vue', {
  AssetTreeTable: {},
  TreeMenu: {},
  BaseList: {},
  assetQuickFilters: () => [],
  mapGetters: () => ({})
})
const tree = await loadComponent('components/Tree/XTree/index.vue', {
  Icon: {},
  TreeFolderIcon: {}
})

for (const currentOrgIsRoot of [true, false]) {
  const org = currentOrgIsRoot ? 'global' : 'regular'
  test(`asset tree respects node editing restrictions in the ${org} organization`, () => {
    const $store = { getters: { currentOrgIsRoot } }
    const { treeSetting } = assetList.data.call({ $store, $t: (key) => key })
    const vm = { $store, treeSetting: { hasRightMenu: true, ...treeSetting }, searchMode: false }
    vm.canMove = tree.computed.canMove.call(vm)
    const data = { id: '1:2', meta: { type: 'node' } }
    assert.equal(tree.methods.allowDrag.call(vm, { data }), !currentOrgIsRoot)
    assert.equal(tree.methods.canDragData.call(vm, data), !currentOrgIsRoot)
    assert.equal(tree.methods.shouldShowMenu.call(vm, data), !currentOrgIsRoot)
  })
}
