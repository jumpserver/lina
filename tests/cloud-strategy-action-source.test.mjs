import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import { transformSync } from 'esbuild'

test('cloud strategy actions switch between naming choices and remote resources', async () => {
  const path = '../src/views/assets/Cloud/Strategy/components/ActionInput.vue'
  const source = await readFile(new URL(path, import.meta.url), 'utf8')
  const script = parse(source).descriptor.script.content
  const { code } = transformSync(script, { format: 'cjs', loader: 'jsx' })
  const module = { exports: {} }
  new Function('module', 'exports', 'require', code)(module, module.exports, () => ({
    resourceTypeOptions: [],
    tableFormatter: () => {}
  }))
  const vm = { $t: (key) => key, value: [], $route: { query: { category: 'host' } } }
  Object.assign(vm, module.exports.default.data.call(vm))
  const { attr, value } = vm.formConfig.fieldsMeta
  const select = (type) =>
    attr.on.change([type], (cleared) => assert.deepEqual(cleared, { value: '' }))
  const choices = () => value.el.options.map((option) => option.value)

  assert.equal(value.el.ajax.url, '')
  for (const type of ['name_strategy', 'platform', 'name_strategy', 'node']) {
    select(type)
    assert.equal(value.el.key, type)
    if (type === 'name_strategy') {
      assert.equal(value.el.ajax.url, '')
      assert.deepEqual(choices(), ['full_name', 'part_name'])
    } else {
      const url =
        type === 'node' ? '/api/v1/assets/nodes/' : '/api/v1/assets/platforms/?category=host'
      assert.equal(value.el.ajax.url, url)
      assert.deepEqual(choices(), [])
    }
  }
})
