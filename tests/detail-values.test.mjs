import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'

const source = (path) => readFile(new URL(`../src/${path}`, import.meta.url), 'utf8')
const uuid = '3f2a9c1e-8b4d-4c2e-9f10-a41b9e2d07c3'

test('detail ids and uuid values copy on click like every other plain value', async () => {
  const script = parse(await source('components/Cards/DetailCard/auto.vue')).descriptor.script
    .content
  const copied = []
  const autoDetail = new Function(
    'h',
    'copy',
    'IBox',
    'DetailCard',
    script.replace(/^import .*$/gm, '').replace('export default', 'return')
  )(
    (type, props, children) => ({ type, props, children }),
    (value) => copied.push(value),
    {},
    {}
  )
  const formatters = autoDetail.methods.defaultFormatter(['id', 'asset_id', 'name'])

  for (const [name, value] of [
    ['id', 'short-id'],
    ['asset_id', uuid],
    ['name', 'web-01']
  ]) {
    const node = formatters[name]({}, value)
    assert.equal(node.type, 'span')
    assert.equal(node.children, value)
    assert.equal(node.props.title, value)
    node.props.onClick()
  }
  assert.deepEqual(copied, ['short-id', uuid, 'web-01'])
  assert.deepEqual(formatters.id({}, '-'), { type: 'span', props: '-', children: undefined })
})

test('detail panel rail keeps vertical titles only for CJK locales', async () => {
  const { hasVerticalRailLabels } = await import('../src/layout/components/Page/railLabels.js')
  for (const locale of ['zh', 'zh_hant', 'zh-Hant', 'ja', 'ko']) {
    assert.equal(hasVerticalRailLabels(locale), true, locale)
  }
  for (const locale of ['en', 'es', 'fr', 'pt_br', 'ru', 'vi', '', undefined]) {
    assert.equal(hasVerticalRailLabels(locale), false, String(locale))
  }
})
