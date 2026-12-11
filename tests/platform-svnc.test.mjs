import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import {
  getAssetProtocolChoices,
  getVisiblePlatformProtocols
} from '../src/views/assets/assetProtocols.js'

test('only explicitly configured platforms and existing SVNC assets offer JumpVNC', () => {
  const ssh = { name: 'ssh', port: 22 }
  const svnc = { name: 'svnc', port: 5922 }
  const protocols = [ssh, svnc]
  assert.deepEqual(getVisiblePlatformProtocols(protocols, true), [ssh])
  assert.deepEqual(getAssetProtocolChoices({ internal: true, protocols }), [ssh])
  assert.deepEqual(getAssetProtocolChoices({ internal: true, protocols }, true), [ssh, svnc])
  assert.deepEqual(getAssetProtocolChoices({ internal: false, protocols }), [ssh, svnc])
  assert.deepEqual(getAssetProtocolChoices({ internal: false, protocols: [ssh] }, true), [ssh])
  assert.deepEqual(getVisiblePlatformProtocols(protocols, false), [ssh, svnc])
  for (const flag of ['default', 'primary', 'required']) {
    const selected = [{ ...svnc, [flag]: true }]
    assert.deepEqual(getVisiblePlatformProtocols(selected, true), selected)
    assert.deepEqual(getAssetProtocolChoices({ internal: true, protocols: selected }), selected)
  }
})

test('account forms use the credential types advertised by the platform protocols', async () => {
  const source = await readFile(new URL(
    '../src/components/Apps/AccountCreateUpdateForm/index.vue', import.meta.url
  ), 'utf8')
  const script = parse(source).descriptor.script.content
    .replace(/^import [\s\S]*? from '[^']+'$/gm, '').replace('export default', 'return')
  const choices = ['password', 'ssh_key', 'ssh_certificate'].map((value) => ({ value }))
  const component = new Function('AutoDataForm', 'getSecretTypeOptions', script)({}, () => choices)
  const svnc = { name: 'svnc', secret_types: ['password'] }
  const ssh = { name: 'ssh', secret_types: choices.map((choice) => choice.value) }
  for (const [asset, expected] of [[{ protocols: [svnc] }, choices.slice(0, 1)], [{ protocols: [svnc, ssh] }, choices], [null, choices]]) {
    const vm = { asset, iPlatform: { protocols: [svnc, ssh] }, fieldsMeta: { secret_type: {} }, form: {} }
    component.methods.setSecretTypeOptions.call(vm)
    assert.deepEqual(vm.fieldsMeta.secret_type.options, expected)
    assert.equal(vm.form.secret_type, 'password')
  }
})

test('ACL group visibility and option scope work for both form renderer callbacks', async () => {
  const source = await readFile(new URL(
    '../src/views/acls/ConnectMethodACL/ConnectMethodAclCreateUpdate.vue', import.meta.url
  ), 'utf8')
  const script = parse(source).descriptor.script.content
    .replace(/^import .*$/gm, '').replace('export default', 'return')
  const dependencies = {
    GenericCreateUpdatePage: {}, Select2: {}, ResourceSelect: {}, rules: {},
    assetJSONSelectMeta: () => ({}), userJSONSelectMeta: () => ({}),
    toM2MJsonParams: () => ['attr_rules', 'encoded']
  }
  const component = new Function(...Object.keys(dependencies), script)(...Object.values(dependencies))
  const field = component.data.call({ $t: (key) => key }).fieldsMeta.connect_methods
  const form = { assets: { type: 'ids', ids: ['asset'] } }
  assert.equal(field.hidden(form), false)
  assert.equal(field.hidden(form, field), false)
  assert.match(field.el.url, /&attr_rules=encoded$/)
  field.hidden({ assets: { type: 'all' } }, field)
  assert.doesNotMatch(field.el.url, /attr_rules|selected=/)
  field.hidden({ connect_methods: ['svnc_client'] }, field)
  assert.match(field.el.url, /&selected=svnc_client$/)
})
