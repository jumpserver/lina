import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'

const source = await readFile(
  new URL('../src/components/Table/TableFormatters/AccountConnectFormatter.vue', import.meta.url),
  'utf8'
)
const script = parse(source)
  .descriptor.script.content.replace(/^import .*$/gm, '')
  .replace('export default', 'return')
const component = new Function('store', 'BaseFormatter', script)({}, {})

test('admin connect menu hides protocols that cannot be connected to', async () => {
  const vm = {
    protocols: [],
    formatterArgs: { assetUrl: '/api/v1/assets/assets/{id}/' },
    $axios: {
      get: async () => ({
        protocols: [
          { name: 'rdp', port: 3389 },
          { name: 'winrm', port: 5985 },
          { name: 'ldap', port: 636 },
          { name: 'ssh', port: 22 }
        ]
      })
    }
  }
  await component.methods.getProtocols.call(vm, 'asset-id')
  assert.deepEqual(
    vm.protocols.map((protocol) => protocol.name),
    ['rdp', 'ssh']
  )
})
