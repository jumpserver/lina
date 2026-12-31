import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { compileFunction } from 'node:vm'
import { parse } from '@vue/compiler-sfc'
import { transformSync } from 'esbuild'
import * as fields from '../src/components/Table/TagSearch/fields.js'
import * as columns from '../src/components/Table/columnFilters.js'
import isFalsey from '../src/components/Table/DataTable/compenents/el-data-table/utils/is-falsey.js'

async function load(path, dependencies = {}) {
  const source = await readFile(new URL(`../src/${path}.vue`, import.meta.url), 'utf8')
  const script = parse(source).descriptor.script.content
  const { code } = transformSync(script, { format: 'cjs' })
  const module = { exports: {} }
  compileFunction(code, ['module', 'exports', 'require'])(
    module,
    module.exports,
    (id) => dependencies[id] || {}
  )
  return module.exports.default
}

const page = await load('views/audits/OperateLog/OperateLogList')
const quick = await load('components/Table/ListTable/TableAction/QuickFilter')
const list = await load('components/Table/ListTable/index', {
  vuex: { mapGetters: () => ({}) },
  'lodash-es': { debounce: (fn) => fn },
  '@/utils/common/time': { getRecentDateRange: () => ({ dateStart: 'from', dateEnd: 'to' }) },
  '@/components/Table/DataTable/compenents/el-data-table/utils/is-falsey': {
    default: isFalsey,
    __esModule: true
  },
  '../TagSearch/expression': fields,
  '../columnFilters.js': columns
})

function setup(query = {}) {
  const props = page.data.call({ $t: (key) => key })
  const filter = { ...quick.data(), ...quick.methods, filters: props.quickFilters }
  quick.mounted.call(filter)
  const table = {
    ...list.data.call({ ...props, $route: { query } }),
    ...list.methods,
    $refs: { quickFilter: filter },
    $emit() {},
    $log: { debug() {} },
    emitQueryChange() {},
    get columnParams() {
      return list.computed.columnParams.call(this)
    }
  }
  filter.$emit = (event, value) => {
    if (event === 'filter') table.filter(value)
  }
  return { table, filter }
}

test('operate logs start with users and allow switching to service accounts or all actors', () => {
  const { table, filter } = setup()
  assert.equal(table.extraQuery.actor_type, 'user')
  const service = filter.iFilters[0].options.find(
    (item) => item.filter.actor_type === 'service_account'
  )
  filter.handleFilterClick(service)
  assert.deepEqual(table.getMergedQuery(), { actor_type: 'service_account' })
  table.filterColumn({ actor_type: undefined })
  assert.deepEqual(table.extraQuery, { date_from: 'from', date_to: 'to' })
  assert.deepEqual(table.getMergedQuery(), {})
})

test('an explicit actor filter replaces the default before the linked list loads', () => {
  const query = { actor_type: 'service_account' }
  const { table } = setup(query)
  assert.equal(table.waitForRouteFilters, true)
  table.search(query)
  assert.equal(table.extraQuery.actor_type, 'service_account')
  assert.deepEqual(table.getMergedQuery(), query)
})
