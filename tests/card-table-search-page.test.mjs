import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'

const source = await readFile(
  new URL('../src/components/Table/CardTable/index.vue', import.meta.url),
  'utf8'
)
const { descriptor } = parse(source)
const component = new Function(
  'mapGetters',
  'Pagination',
  'TableAction',
  'IBox',
  'Panel',
  'Drawer',
  'eventBus',
  descriptor.script.content
    .replace(/^import[\s\S]*?from ['"][^'"]+['"]\s*$/gm, '')
    .replace('export default', 'return')
)(() => ({ hasValidLicense: () => true }), {}, {}, {}, {}, {}, { on() {}, off() {} })

function createTable() {
  const requestedUrls = []
  const vm = {
    ...component.data.call({ submitBtnText: '' }),
    ...component.methods,
    tableConfig: {
      url: '/api/v1/terminal/applets/',
      extraQuery: {}
    },
    tableUrl: '/api/v1/terminal/applets/',
    axiosConfig: {},
    $refs: {},
    $axios: {
      async get(url) {
        requestedUrls.push(url)
        return { data: { count: 0, results: [] } }
      }
    }
  }
  return { vm, requestedUrls }
}

test('搜索时重置到第一页，避免携带旧分页偏移', async () => {
  const { vm, requestedUrls } = createTable()
  vm.page = 2

  vm.search({ name: 'scan-card-01' })
  await new Promise((resolve) => setImmediate(resolve))

  assert.equal(vm.page, 1, '搜索后页码必须回到第一页')
  assert.equal(requestedUrls.length, 1)
  assert.match(requestedUrls[0], /[?&]offset=0(?:&|$)/, '请求不能沿用第二页的 offset')
  assert.match(requestedUrls[0], /[?&]name=scan-card-01(?:&|$)/, '搜索条件必须保留')
})
