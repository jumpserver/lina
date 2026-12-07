import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'

const source = await readFile(
  new URL('../src/views/assets/Platform/PlatformDetail/Automation.vue', import.meta.url),
  'utf8'
)
const script = parse(source)
  .descriptor.script.content.replace(/^import .*$/gm, '')
  .replace('export default', 'return')
const setUrlId = (url, id) => `${url.replace(/\/$/, '')}/${id}/`
const component = new Function(
  'IBox',
  'GenericCreateUpdateForm',
  'platformFieldsMeta',
  'setAutomations',
  'updateAutomationParams',
  'setUrlId',
  'mapGetters',
  script
)({}, {}, () => ({}), () => {}, () => {}, setUrlId, () => ({}))

test('automation tab reads form metadata from the platform detail url', () => {
  const vm = { object: { id: 38, internal: false }, $hasPerm: () => true }
  const data = component.data.call(vm)
  // The list url only describes POST; the tab submits PATCH to the platform.
  assert.equal(data.getUrl(), '/api/v1/assets/platforms/38/')
  assert.equal(data.submitMethod(), 'patch')
})
