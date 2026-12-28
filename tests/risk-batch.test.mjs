import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { compileFunction } from 'node:vm'
import { compile } from '@vue/compiler-dom'
import { parse } from '@vue/compiler-sfc'
import { renderToString } from '@vue/server-renderer'
import * as Vue from 'vue'

async function load(name, deps) {
  const path = `../src/views/accounts/RiskDetect/RiskHandlerFormatter/${name}.vue`
  const { descriptor } = parse(await readFile(new URL(path, import.meta.url), 'utf8'))
  const script = descriptor.script.content
    .replace(/^import .*$/gm, '')
    .replace('export default', 'return')
  const component = compileFunction(script, Object.keys(deps))(...Object.values(deps))
  const { code } = compile(descriptor.template.content, { prefixIdentifiers: true })
  component.render = compileFunction(code, ['Vue'])(Vue)
  return component
}

const handler = await load('index', {
  BaseFormatter: {},
  ProcessingDialog: {},
  ReviewDraw: {},
  riskActions: [{ name: 'ignore' }],
  sleep: async () => {}
})

function risk(id, value = '0') {
  return {
    id,
    username: id,
    asset: { id: 'host' },
    risk: { value: 'weak_password' },
    status: { value }
  }
}

async function ignore(props, errors = {}) {
  const calls = []
  const vm = {
    ...handler.methods,
    ...props,
    $emit() {},
    $message: { warning() {} },
    $t: (key) => key,
    $axios: {
      async post(url, data) {
        calls.push(data.username)
        const status = errors[data.username]
        if (status) throw Object.assign(new Error('Failed'), { response: { status } })
        return { status: { value: '2' } }
      }
    }
  }
  await vm.handleCommon('ignore', { comment: 'Reviewed' })
  return calls
}

test('batch actions process only checked pending risks in table order and update the original rows', async () => {
  const totalData = [risk('a'), risk('b'), risk('c'), risk('closed', '1')]
  const selectedRows = ['c', 'closed', 'missing', 'a'].map((id) => ({ id }))
  let props
  const batch = await load('BatchResolveDialog', {
    Dialog: (_, { slots }) => slots.default(),
    DataTable: () => null,
    HandleDropdown: (attrs) => {
      props = attrs
      return null
    }
  })
  batch.created = function () {
    this.tableConfig.totalData = totalData
    this.handleSelectionChange(selectedRows)
  }
  const app = Vue.createSSRApp(batch, { visible: true, risks: totalData })
  app.component('ElSelect', () => null)
  app.component('ElOption', () => null)
  app.config.globalProperties.$t = app.config.globalProperties.$tc = (key) => key
  await renderToString(app)
  assert.deepEqual(await ignore(props), ['a', 'c'])
  assert.deepEqual(
    totalData.map((row) => row.status.value),
    ['2', '0', '2', '1']
  )
})

test('an empty batch never falls back to the single-row action', async () => {
  const row = risk('single')
  assert.deepEqual(await ignore({ rows: [], row }), [])
  assert.deepEqual(await ignore({ row }), ['single'])
})

test('failed risks keep their status and cancelled authentication stops the batch', async () => {
  const rows = ['a', 'b', 'c', 'd'].map((id) => risk(id))
  assert.deepEqual(await ignore({ rows }, { a: 500, c: 412 }), ['a', 'b', 'c'])
  assert.deepEqual(
    rows.map((row) => row.status.value),
    ['0', '2', '0', '0']
  )
})
