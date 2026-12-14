import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { compileTemplate as compileSfcTemplate, parse } from '@vue/compiler-sfc'

const reportsDirectory = new URL('../src/views/reports/', import.meta.url)

async function load(name, dependencies = {}) {
  const source = await readFile(new URL(name, reportsDirectory), 'utf8')
  const { descriptor, errors } = parse(source)
  assert.deepEqual(errors, [], `${name} must parse without errors`)
  const script = descriptor.script.content
    .replace(/^import[\s\S]*?from\s+['"][^'"]+['"]\s*$/gm, '')
    .replace('export default', 'return')
  const options = new Function(...Object.keys(dependencies), script)(...Object.values(dependencies))
  return { source, descriptor, options }
}

function compileTemplate({ descriptor }) {
  return compileSfcTemplate({
    source: descriptor.template.content,
    filename: 'report-view.vue',
    id: 'report-view'
  }).code
}

// Mirrors how the SFC exposes iVisible: get from the prop, set by emitting upward.
function createView(options, { visible = true } = {}) {
  const emitted = []
  const view = {
    visible,
    report: null,
    reportId: '1',
    submitting: false,
    $emit: (event, payload) => emitted.push([event, payload]),
    $t: (key) => key,
    $nextTick: () => Promise.resolve(),
    $message: { success() {} }
  }
  for (const [name, method] of Object.entries(options.methods || {})) {
    view[name] = method.bind(view)
  }
  Object.defineProperty(view, 'iVisible', {
    get: () => options.computed.iVisible.get.call(view),
    set: (value) => options.computed.iVisible.set.call(view, value)
  })
  if (typeof options.computed.isEdit === 'function') {
    Object.defineProperty(view, 'isEdit', {
      get: () => options.computed.isEdit.call(view)
    })
  }
  return { view, emitted }
}

const createDialog = await load('base/CreateReportDialog.vue', {
  Dialog: {},
  normalizeReportDays: () => '7'
})

const exportDialog = await load('base/ReportExportDialog.vue', {
  Dialog: {},
  SegmentedControl: {},
  download: () => {},
  appendQuery: () => '',
  pickReportQuery: () => ({})
})

const rightAction = await load('base/RightAction.vue', {
  CreateReportDialog: {},
  ReportExportDialog: {},
  buildCustomReportRouteQuery: () => ({}),
  normalizeReportDays: () => '7',
  fetchReportDetailShared: async () => ({}),
  invalidateReportDetailCache: () => {}
})

test('CreateReportDialog emits update:visible from the iVisible setter', () => {
  const { view, emitted } = createView(createDialog.options)
  assert.equal(view.iVisible, true)
  view.iVisible = false
  assert.deepEqual(emitted, [['update:visible', false]])
  assert.equal(createDialog.options.computed.iVisible.get.call(view), true)
})

test('CreateReportDialog Cancel path emits update:visible with false', () => {
  const { view, emitted } = createView(createDialog.options)
  createDialog.options.methods.handleClose.call(view)
  assert.deepEqual(emitted, [['update:visible', false]])
})

test('CreateReportDialog Confirm path emits created and closes after a successful submit', async () => {
  const { view, emitted } = createView(createDialog.options)
  view.getPayload = () => ({ name: 'report-2026-12-11' })
  view.$axios = { post: async () => ({ id: 7, name: 'report-2026-12-11' }) }
  let validation
  view.$refs = { form: { validate: (callback) => (validation = callback(true)) } }
  createDialog.options.methods.handleSubmit.call(view)
  await validation
  assert.equal(emitted[0][0], 'created')
  assert.deepEqual(emitted[1], ['update:visible', false])
  assert.equal(view.submitting, false)
})

test('ReportExportDialog emits update:visible from the iVisible setter and close path', () => {
  const { view, emitted } = createView(exportDialog.options)
  view.iVisible = false
  exportDialog.options.methods.handleClose.call(view)
  assert.deepEqual(emitted, [
    ['update:visible', false],
    ['update:visible', false]
  ])
})

test('dialog components declare the events they emit', () => {
  assert.deepEqual(createDialog.options.emits, ['update:visible', 'created'])
  assert.deepEqual(exportDialog.options.emits, ['update:visible'])
})

test('compiled templates use v-model:visible instead of :visible.sync', () => {
  const createCode = compileTemplate(createDialog)
  const exportCode = compileTemplate(exportDialog)
  const actionCode = compileTemplate(rightAction)

  assert.match(createCode, /onUpdate:visible/)
  assert.match(exportCode, /onUpdate:visible/)
  assert.match(actionCode, /onUpdate:visible/)
  assert.match(actionCode, /showCreateDialog\) = \$event/)
  assert.match(actionCode, /showExportDialog\) = \$event/)
})

test('no report view keeps the Vue 2 .sync modifier', async () => {
  const entries = await readdir(reportsDirectory, { recursive: true })
  const views = entries.filter((entry) => entry.endsWith('.vue'))
  assert.ok(views.length > 0)
  for (const view of views) {
    const source = await readFile(new URL(view, reportsDirectory), 'utf8')
    assert.doesNotMatch(source, /\.sync\s*=/, `${view} still uses the removed Vue 2 .sync modifier`)
  }
})
