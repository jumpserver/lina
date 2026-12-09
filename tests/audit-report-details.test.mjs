import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import * as content from '../src/views/reports/center/reportContent.js'

const source = await readFile(
  new URL('../src/views/reports/center/index.vue', import.meta.url),
  'utf8'
)
const script = parse(source)
  .descriptor.script.content.replace(/^import [^']*'[^']+'$/gm, '')
  .replace('export default', 'return')
const dependencies = {
  ...content,
  Page: {},
  IBox: {},
  PeriodPicker: {},
  Echart: {},
  reportEvidenceLink: () => '',
  defaultRange: () => ({})
}
const report = new Function(...Object.keys(dependencies), script)(...Object.values(dependencies))

function createView(selectedTheme, selectedSection, sections) {
  const view = { ...report.data(), selectedTheme, selectedSection, snapshot: { sections } }
  for (const [name, fn] of Object.entries(report.methods)) view[name] = fn.bind(view)
  for (const key of [
    'isTopicView',
    'section',
    'tableRowsByKey',
    'allTables',
    'trendTable',
    'distributionTables'
  ]) {
    Object.defineProperty(view, key, { get: report.computed[key].bind(view) })
  }
  return view
}

test('security analysis preserves all login columns, metrics and both sample pages', () => {
  const columns = ['time', 'user', 'ip', 'city', 'reason', 'evidence'].map((key) => ({ key }))
  const rows = Array.from({ length: 20 }, (_, i) => ({
    user: 'example-' + i,
    evidence: { label: String(i) }
  }))
  const table = { key: 'login_failures', columns, rows, total: 50, truncated: true }
  const metrics = Array.from({ length: 10 }, (_, i) => ({
    key: 'metric-' + i,
    value: i === 0 ? 50 : 0
  }))
  const sections = [
    { key: 'overview', metrics: metrics.slice(0, 2), tables: [] },
    { key: 'security', metrics, tables: [table] }
  ]
  const view = createView('security', 'security', sections)
  assert.deepEqual(view.section.metrics, metrics)
  assert.deepEqual(view.detailTables(view.section), [table])
  assert.deepEqual(view.tablePageRows(table), rows.slice(0, 10))
  view.setTablePage(table, 2)
  assert.deepEqual(view.tablePageRows(table), rows.slice(10))
  assert.equal(sections[0].tables.length, 0)
  assert.equal(sections[0].metrics.length, 2)
})

test('topic tabs retain overview metrics and charts without mixing in unrelated records', () => {
  const extra = { key: 'summary', value: 1 }
  const distribution = {
    key: 'breakdown',
    columns: [{ key: 'name' }, { key: 'count' }],
    rows: [{ name: 'example', count: 3 }]
  }
  for (const key of ['activity', 'security', 'inventory', 'account']) {
    const metric = { key, value: 0 }
    const overview = { key: 'overview', metrics: [extra, { key, value: 10 }], tables: [] }
    const topic = { key, metrics: [metric], tables: [{ key, rows: [{ id: key }] }] }
    const health = { key: 'account_health', metrics: [], tables: [distribution] }
    const sections = [overview, topic, health]
    const view = createView(key, key, sections)
    assert.deepEqual(view.section.metrics, [metric, extra])
    assert.deepEqual(view.detailTables(view.section), topic.tables)
    assert.deepEqual(view.distributionTables, [distribution])
    const fallback = createView(key, 'overview', sections)
    assert.deepEqual(fallback.section.metrics, view.section.metrics)
    assert.deepEqual(fallback.section.tables, topic.tables)
    assert.equal(createView('audit', key, sections).section, topic)
    assert.equal(createView(key, 'account_health', sections).section, health)
    assert.equal(createView('audit', 'overview', sections).section, overview)
  }
})

const keys = ['audit', 'activity', 'security', 'inventory', 'account']
const chapters = ['overview', ...keys.slice(1), 'account_health', 'remediation']
const themes = keys.map((key) => ({
  key,
  title: 'title-' + key,
  can_generate: true,
  chapters:
    key === 'audit'
      ? chapters
      : [
          'overview',
          key,
          ...(['inventory', 'account'].includes(key) ? ['account_health'] : []),
          ...(key === 'account' ? ['remediation'] : [])
        ]
}))

function navigation(allowed, requestedTheme, requestedSection) {
  const view = {
    catalog: { themes: allowed, chapters: chapters.map((key) => ({ key })) },
    requestedTheme,
    requestedSection,
    $t: (key) => key,
    range: { start: '2026-01-01', end: '2026-01-31' },
    $route: { query: { oid: 'example' } },
    $router: {
      push(route) {
        view.target = route
      }
    }
  }
  for (const [name, fn] of Object.entries(report.methods)) view[name] = fn.bind(view)
  for (const [name, fn] of Object.entries(report.computed)) {
    Object.defineProperty(view, name, { get: fn.bind(view) })
  }
  return view
}

test('theme titles, order and editor defaults use the same catalog, including on extra chapters', () => {
  for (const theme of themes) {
    const view = navigation(themes, theme.key, 'overview')
    assert.deepEqual(
      view.themes.map((item) => item.title),
      themes.map((item) => item.title)
    )
    assert.equal(view.selectedSection, theme.key === 'audit' ? 'overview' : theme.key)
    assert.deepEqual(
      view.extraChapters.map((item) => item.key),
      theme.chapters.filter((key) => ['account_health', 'remediation'].includes(key))
    )
    for (const section of [view.primarySection, ...view.extraChapters.map((item) => item.key)]) {
      view.requestedSection = section
      assert.equal(view.selectedSection, section)
      view.openEditor()
      assert.deepEqual(view.target.query, { theme: theme.key, ...view.range })
    }
  }
})

test('restricted catalogs retain available chapters and old topic links', () => {
  const auditOnly = navigation([themes[0]], 'audit', 'security')
  assert.equal(auditOnly.selectedSection, 'security')
  assert.equal(auditOnly.selectedTheme, 'audit')
  auditOnly.openTopic('activity')
  assert.deepEqual(auditOnly.target.query, { oid: 'example', theme: 'audit', section: 'activity' })
  const securityOnly = navigation([themes[2]], 'audit', 'account_health')
  assert.equal(securityOnly.selectedTheme, 'security')
  assert.equal(securityOnly.selectedSection, 'security')
  assert.deepEqual(securityOnly.extraChapters, [])
  assert.equal(navigation(themes, 'audit', 'security').selectedTheme, 'security')
  assert.equal(navigation([]).currentTheme, undefined)
})
