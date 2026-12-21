import assert from 'node:assert/strict'
import test from 'node:test'
import {
  markClippedCells,
  updateCellOverflow
} from '../src/components/Table/AutoDataTable/cell-overflow.js'

function fakeCell({
  scrollWidth,
  clientWidth = 100,
  scrollLeft = 0,
  text = 'value',
  rich = false
}) {
  const classes = new Set()
  const attributes = {}
  return {
    scrollWidth,
    clientWidth,
    scrollLeft,
    textContent: ` ${text} `,
    dataset: {},
    classList: {
      toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
      contains: (name) => classes.has(name)
    },
    get title() {
      return attributes.title
    },
    set title(value) {
      attributes.title = value
    },
    removeAttribute: (name) => delete attributes[name],
    querySelector: () => (rich ? {} : null)
  }
}

test('marks a clipped plain cell and exposes its full value on hover', () => {
  const cell = fakeCell({ scrollWidth: 180, text: 'http://192.168.31.1/cgi-bin/luci/web' })
  updateCellOverflow(cell)
  assert.ok(cell.classList.contains('is-clipped'))
  assert.ok(!cell.classList.contains('is-scrolled-end'))
  assert.equal(cell.title, 'http://192.168.31.1/cgi-bin/luci/web')
})

test('drops the fade once the value is scrolled to its end', () => {
  const cell = fakeCell({ scrollWidth: 180, scrollLeft: 80 })
  updateCellOverflow(cell)
  assert.ok(cell.classList.contains('is-scrolled-end'))
})

test('leaves fitting cells and rich cells without an added title', () => {
  const fitting = fakeCell({ scrollWidth: 100 })
  const rich = fakeCell({ scrollWidth: 180, rich: true })
  markClippedCells({ querySelectorAll: () => [fitting, rich] })
  assert.ok(!fitting.classList.contains('is-clipped'))
  assert.equal(fitting.title, undefined)
  assert.ok(rich.classList.contains('is-clipped'))
  assert.equal(rich.title, undefined)
})

test('removes only the title it added when the cell fits again', () => {
  const cell = fakeCell({ scrollWidth: 180 })
  updateCellOverflow(cell)
  cell.scrollWidth = 100
  updateCellOverflow(cell)
  assert.ok(!cell.classList.contains('is-clipped'))
  assert.equal(cell.title, undefined)
})
