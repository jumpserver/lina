import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'

const source = await readFile(
  new URL('../src/components/Form/FormFields/DurationInput.vue', import.meta.url),
  'utf8'
)
const { descriptor } = parse(source)
const component = new Function(descriptor.script.content.replace('export default', 'return'))()

function mount(props) {
  const vm = { $t: (key) => key, emitted: [], ...props }
  vm.$emit = (_event, value) => vm.emitted.push(value)
  Object.assign(vm, component.data.call(vm))
  for (const [name, method] of Object.entries(component.methods)) vm[name] = method.bind(vm)
  vm.unitOptions = component.computed.unitOptions.call(vm)
  return vm
}

test('minute fields keep their existing units and pick the largest exact unit', () => {
  const vm = mount({ modelValue: 2880, baseUnit: 'minute' })
  assert.deepEqual(
    vm.unitOptions.map(({ value }) => value),
    [1, 60, 1440]
  )
  assert.equal(vm.unit, 1440)
  assert.equal(vm.amount, '2')
})

test('hour fields offer hours and days and convert days back to hours', () => {
  const vm = mount({ modelValue: 36, baseUnit: 'hour' })
  assert.deepEqual(
    vm.unitOptions.map(({ label, value }) => [label, value]),
    [
      ['Hour', 1],
      ['Days', 24]
    ]
  )
  assert.equal(vm.unit, 1)
  vm.updateUnit(24)
  assert.equal(vm.amount, '1.5')
  vm.updateAmount('2')
  assert.equal(vm.emitted.at(-1), 48)
  vm.updateAmount('0.01')
  assert.ok(Number.isNaN(vm.emitted.at(-1)), 'fractions finer than one hour are rejected')
})

test('empty and zero values stay in the base unit', () => {
  assert.equal(mount({ modelValue: '', baseUnit: 'hour' }).amount, '')
  const zero = mount({ modelValue: 0, baseUnit: 'hour' })
  assert.equal(zero.unit, 1)
  assert.equal(zero.amount, '0')
})
