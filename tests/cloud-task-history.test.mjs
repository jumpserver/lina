import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import { renderToString } from '@vue/server-renderer'
import { transformSync } from 'esbuild'
import { h } from 'vue'

const path = '../src/views/assets/Cloud/Account/AccountDetail/TaskHistoryList.vue'
const { script } = parse(await readFile(new URL(path, import.meta.url), 'utf8')).descriptor
const { code } = transformSync(script.content, { format: 'cjs', loader: 'jsx', jsxFactory: 'h' })
const module = { exports: {} }
new Function('module', 'exports', 'require', 'h', code)(module, module.exports, () => ({}), h)
const vm = { ...module.exports.default.methods, $t: (key) => key }

test('cloud tag changes hide both fingerprints and preserve other field values', async () => {
  const row = {
    changed_fields: ['cloud_tags', 'name', 'label_ids'],
    before: { cloud_tags: 'a'.repeat(64), name: '<old>', label_ids: [] },
    after: { cloud_tags: 'b'.repeat(64), name: 'c'.repeat(64), label_ids: ['new'] }
  }
  const html = await renderToString(vm.formatDiff(row))
  assert.match(html, /CloudTagsUpdated/)
  assert.ok(!html.includes(row.before.cloud_tags) && !html.includes(row.after.cloud_tags))
  assert.ok(html.includes('&lt;old&gt; → ' + row.after.name))
  assert.match(html, /Labels/)
  assert.match(html, /\[\] → \[&quot;new&quot;\]/)
})

test('a cloud tag change needs no snapshots and an empty diff stays empty', async () => {
  const html = await renderToString(vm.formatDiff({ changed_fields: ['cloud_tags'] }))
  assert.match(html, /CloudTagsUpdated/)
  assert.ok(!html.includes('→'))
  assert.equal(vm.formatDiff({ changed_fields: [] }), '-')
})
