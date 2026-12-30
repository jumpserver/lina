import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import { renderToString } from '@vue/server-renderer'
import { transformSync } from 'esbuild'
import { h } from 'vue'
import {
  formatSecondaryAddresses,
  secondaryAddressTypes,
  secondaryAddressTypeLabel
} from '../src/views/assets/secondaryAddresses.js'

const path = '../src/views/assets/Cloud/Account/AccountDetail/TaskHistoryList.vue'
const { script } = parse(await readFile(new URL(path, import.meta.url), 'utf8')).descriptor
const { code } = transformSync(script.content, { format: 'cjs', loader: 'jsx', jsxFactory: 'h' })
const module = { exports: {} }
new Function('module', 'exports', 'require', 'h', code)(
  module,
  module.exports,
  () => ({ formatSecondaryAddresses }),
  h
)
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

test('cloud address changes show readable secondary addresses and distinguish the primary address', async () => {
  const row = {
    changed_fields: ['address', 'secondary_addresses'],
    before: { address: '10.0.0.1', secondary_addresses: { '203.0.113.8': 'eip' } },
    after: {
      address: '203.0.113.8',
      secondary_addresses: { '10.0.0.1': 'private_ip', 'db.example.org': 'domain' }
    }
  }
  const html = await renderToString(vm.formatDiff(row))
  assert.match(html, /AssetPrimaryAddress/)
  assert.match(html, /AssetSecondaryAddresses/)
  assert.ok(
    html.includes('203.0.113.8 (EIP) → 10.0.0.1 (PrivateIP), db.example.org (AssetDomainName)')
  )
  assert.equal(vm.stringifyDiffValue({}, 'secondary_addresses'), '-')
})

test('secondary address choices use the same six labels in forms, assets and sync history', () => {
  assert.equal(
    formatSecondaryAddresses({ '192.0.2.1': 'other' }, vm.$t),
    '192.0.2.1 (AssetNormalAddress)'
  )
  assert.deepEqual(secondaryAddressTypes, [
    'normal',
    'eip',
    'vip',
    'public_ip',
    'private_ip',
    'domain'
  ])
  assert.deepEqual(
    secondaryAddressTypes.map((type) => secondaryAddressTypeLabel(type, vm.$t)),
    ['AssetNormalAddress', 'EIP', 'VIP', 'PublicIP', 'PrivateIP', 'AssetDomainName']
  )
})
