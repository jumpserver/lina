import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { compileScript, parse } from '@vue/compiler-sfc'
import * as Vue from 'vue'

const source = (path) => readFile(new URL(`../src/${path}`, import.meta.url), 'utf8')
const IdentifierValue = { name: 'IdentifierValue' }
const uuid = '3f2a9c1e-8b4d-4c2e-9f10-a41b9e2d07c3'

test('detail ids and uuid values use the identifier view, other values stay plain', async () => {
  const script = parse(await source('components/Cards/DetailCard/auto.vue')).descriptor.script.content
  const autoDetail = new Function(
    'h', 'IdentifierValue', 'copy', 'IBox', 'DetailCard',
    script.replace(/^import .*$/gm, '').replace('export default', 'return')
  )((type, props) => ({ type, props }), IdentifierValue, () => {}, {}, {})
  const formatters = autoDetail.methods.defaultFormatter(['id', 'asset_id', 'name', 'comment'])

  assert.deepEqual(formatters.id({}, 'short-id'), { type: IdentifierValue, props: { value: 'short-id' } })
  assert.equal(formatters.asset_id({}, uuid).type, IdentifierValue)
  assert.equal(formatters.name({}, 'web-01').type, 'span')
  assert.equal(formatters.comment({}, `see ${uuid}`).type, 'span')
  assert.equal(formatters.id({}, '-').type, 'span')
})

test('identifiers keep both ends visible and copy a selection without layout breaks', async () => {
  const { descriptor } = parse(await source('components/Cards/DetailCard/IdentifierValue.vue'))
  const code = compileScript(descriptor, { id: 'identifier' }).content
  const selection = { toString: () => '3f2a9c1e-8b4d-4c2e-9f10-\na41b9e2d07c3' }
  const component = new Function(
    'Vue', 'copyText', 'window',
    code.replace(/import (.*) from 'vue'/, 'const $1 = Vue')
      .replace(/^import .*$/gm, '')
      .replace('export default', 'return')
  )(Vue, async () => true, { getSelection: () => selection })

  const setup = (value) => component.setup({ value }, { expose() {} })
  const long = setup(uuid)
  assert.equal(long.head.value + long.tail.value, uuid)
  assert.equal(long.tail.value, 'a41b9e2d07c3')
  assert.equal(setup('short-id').tail.value, '')

  let copied
  let prevented = false
  long.copySelection({
    clipboardData: { setData: (type, value) => (copied = [type, value]) },
    preventDefault: () => (prevented = true)
  })
  assert.deepEqual(copied, ['text/plain', uuid])
  assert.equal(prevented, true)
})
