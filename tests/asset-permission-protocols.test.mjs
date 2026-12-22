import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import validator from 'async-validator'

async function loadComponent(path, dependencies) {
  const source = await readFile(new URL(`../src/${path}.vue`, import.meta.url), 'utf8')
  const script = parse(source)
    .descriptor.script.content.replace(/^import[\s\S]*?from ['"][^'"]+['"]\s*$/gm, '')
    .replace('export default', 'return')
  return new Function(...Object.keys(dependencies), script)(...Object.values(dependencies))
}

const selector = await loadComponent('components/Form/FormFields/AllOrSpec', { Select2: {} })
const page = await loadComponent('views/perms/AssetPermission/AssetPermissionCreateUpdate', {
  GenericCreateUpdatePage: {},
  ResourceSelect: {},
  NodeSelect: {},
  AccountFormatter: {},
  ExpireNoticePolicy: {},
  ExpireSoonNoticeMinutes: {},
  PermissionActions: {},
  AllAccount: '@ALL',
  ProtocolsSelect: selector
})
const $t = (key) => key
const { initial, fieldsMeta } = page.data.call({ $route: { query: {} }, $t })

function loadProtocols(value) {
  const vm = { $t, resource: 'Protocols', value, ...selector.methods }
  Object.assign(vm, selector.data.call(vm))
  Object.defineProperty(vm, 'iValue', { get: selector.computed.iValue })
  selector.mounted.call(vm)
  return vm
}

test('new permissions default to all protocols, but an empty saved list stays unspecified', () => {
  assert.deepEqual(initial.protocols, ['all'])
  assert.equal(loadProtocols(initial.protocols).type, 'all')
  const empty = loadProtocols([])
  assert.equal(empty.type, 'spec')
  assert.deepEqual(empty.iValue, [])

  const existing = loadProtocols(['ssh'])
  assert.equal(existing.type, 'spec')
  assert.deepEqual(existing.iValue, ['ssh'])
  selector.watch.value.call(existing, [])
  assert.deepEqual(existing.iValue, [])
})

test('the permission form rejects an empty selection until a protocol or all is chosen', async () => {
  const schema = new validator.default({ protocols: fieldsMeta.protocols.rules })
  const vm = loadProtocols(initial.protocols)
  vm.type = 'spec'
  await assert.rejects(schema.validate({ protocols: vm.iValue }, { suppressWarning: true }))
  vm.selected = ['ssh']
  await schema.validate({ protocols: vm.iValue })
  vm.type = 'all'
  assert.deepEqual(vm.iValue, ['all'])
  await schema.validate({ protocols: vm.iValue })
})
