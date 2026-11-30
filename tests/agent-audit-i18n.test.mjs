import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import * as Vue from 'vue'
import { compileScript, parse } from '@vue/compiler-sfc'
import { transformSync } from 'esbuild'

async function setupAudit(t, filename) {
  const source = await readFile(
    new URL(`../src/views/audits/AgentAudit/${filename}`, import.meta.url),
    'utf8'
  )
  const script = compileScript(parse(source).descriptor, { id: 'agent-audit-i18n' })
  const dependencies = {
    vue: { ...Vue, onMounted() {}, onActivated() {}, onDeactivated() {}, onBeforeUnmount() {} },
    'vue-router': { useRoute: () => ({ params: {}, query: {} }), useRouter: () => ({}) },
    vuex: { useStore: () => ({ getters: { currentOrg: { id: 'org-id' } } }) },
    'vue-i18n': { useI18n: () => ({ t: (key) => key }) },
    '@/utils/jms/permission': { hasPermission: () => false }
  }
  const module = { exports: {} }
  new Function(
    'module',
    'exports',
    'require',
    transformSync(script.content, { format: 'cjs' }).code
  )(module, module.exports, (id) => dependencies[id] || {})
  const scope = Vue.effectScope()
  t.after(() => scope.stop())
  return scope.run(() => module.exports.default.setup({ kind: 'actions' }, { expose() {} }))
}

test('Agent audit links and details use localized labels while retaining raw values', async (t) => {
  const row = {
    id: 'action-id',
    kind: 'execute_command',
    kind_display: '执行命令',
    status: 'succeeded',
    status_display: '成功'
  }
  const list = await setupAudit(t, 'List.vue')
  const title = list.columnsMeta.value.kind.formatterArgs.getTitle
  assert.equal(title({ row }), '执行命令')
  assert.equal(title({ row: { kind: 'future_operation' } }), 'future_operation')
  const detail = await setupAudit(t, 'index.vue')
  detail.item.value = row
  const values = Object.fromEntries(detail.detailItems.value.map(({ key, value }) => [key, value]))
  assert.equal(values.Operation, '执行命令')
  assert.equal(values.Status, '成功')
  assert.equal(row.kind, 'execute_command')
  assert.equal(row.status, 'succeeded')
})
