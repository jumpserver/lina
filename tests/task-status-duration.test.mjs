import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'

const source = await readFile(
  new URL('../src/components/Table/TableFormatters/TaskStatusFormatter.vue', import.meta.url),
  'utf8'
)
const { descriptor } = parse(source)
const formatter = new Function(
  'BaseFormatter',
  'StatusLabel',
  'formatExecutionDuration',
  descriptor.script.content.replace(/^import .*$/gm, '').replace('export default', 'return')
)({}, {}, (row) => `${row.duration ?? row.time_cost}s`)

for (const prop of ['duration', 'time_cost']) {
  test(`status only shows elapsed time when the ${prop} column is absent or hidden`, () => {
    const context = { row: { [prop]: 3.72 }, visibleColumnProps: new Set(['status', prop]) }
    assert.equal(formatter.computed.duration.call(context), '')
    context.visibleColumnProps.delete(prop)
    assert.equal(formatter.computed.duration.call(context), '3.72s')
    assert.equal(formatter.computed.duration.call({ row: context.row }), '3.72s')
  })
}
