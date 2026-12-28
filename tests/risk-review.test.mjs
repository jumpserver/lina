import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { compile } from '@vue/compiler-dom'
import { parse } from '@vue/compiler-sfc'
import { renderToString } from '@vue/server-renderer'
import * as Vue from 'vue'

const path = '../src/views/accounts/RiskDetect/RiskHandlerFormatter/ReviewDrawer.vue'
const { descriptor } = parse(await readFile(new URL(path, import.meta.url), 'utf8'))
const script = descriptor.script.content
  .replace(/^import .*$/gm, '')
  .replace('export default', 'return')
const slot = (_, { slots }) => Vue.h('div', [slots.default?.(), slots.footer?.()])
const drawer = new Function('riskActions', 'toSafeLocalDateStr', script)(
  [{ name: 'ignore', label: 'Ignore alert' }],
  String
)
drawer.render = new Function(
  'Vue',
  compile(descriptor.template.content, { prefixIdentifiers: true }).code
)(Vue)

function renderReview(props, root = true) {
  const app = Vue.createSSRApp(drawer, { visible: true, ...props })
  for (const name of [
    'ElDrawer',
    'ElTag',
    'ElTimeline',
    'ElTimelineItem',
    'ElInput',
    'ElButton',
    'SvgIcon'
  ]) {
    app.component(name, slot)
  }
  app.config.globalProperties.$store = { getters: { currentOrgIsRoot: root } }
  app.config.globalProperties.$t = (key, params) => (params ? `${key} ${params.risk}` : key)
  app.config.globalProperties.$tc = app.config.globalProperties.$t
  return renderToString(app)
}

function render(risk, details) {
  return renderReview({ row: { asset: { name: 'server' }, username: 'admin', risk, details } })
}

test('reviews show the selected accounts and keep actions scoped to the organization and status', async () => {
  const row = {
    id: 1,
    username: 'admin',
    asset: { name: 'server' },
    risk: { value: 'weak_password', label: 'Weak password' },
    status: { value: '0' }
  }
  const second = { ...row, id: 2, username: 'alice' }
  const batch = await renderReview({ rows: [row, second] }, false)
  assert.match(batch, /admin/)
  assert.match(batch, /alice/)
  assert.match(batch, /IgnoreAlert/)
  assert.doesNotMatch(batch, /Reopen/)

  const single = await renderReview({ row })
  assert.match(single, /server/)
  assert.match(single, /Weak password/)
  assert.doesNotMatch(single, /IgnoreAlert|Reopen/)
  const closed = await renderReview({ row: { ...row, status: { value: '1' } } }, false)
  assert.match(closed, /Reopen/)
  assert.doesNotMatch(closed, /IgnoreAlert/)
})

test('first and repeat detections use the risk label supplied by the server', async () => {
  for (const risk of [
    { value: 'repeated_password', label: 'Reused password' },
    { value: 'leaked_password', label: 'Exposed password' }
  ]) {
    const first = await render(risk, [{ type: 'init' }])
    const again = await render(risk, [{ type: 'refind' }])
    assert.ok(first.includes(`RiskFirstDetected ${risk.label}`))
    assert.ok(again.includes(`RiskDetectedAgain ${risk.label}`))
  }
})

test('review history renders the action and escapes user and asset data', async () => {
  const html = await render({ value: 'groups_changed', label: '<staff>' }, [
    { type: 'init' },
    { diff: '+ <b>group</b>' },
    { type: 'process', action: 'ignore', comment: '<note>', processor: '<admin>' },
    { type: 'process', action: '<unknown>' }
  ])
  assert.match(html, /&lt;staff&gt;/)
  assert.match(html, /&lt;unknown&gt;/)
  assert.match(html, /Ignore alert/)
  assert.match(html, /&lt;note&gt;/)
  assert.match(html, /&lt;admin&gt;/)
  assert.match(html, /\+ &lt;b&gt;group&lt;\/b&gt;/)
})

test('untyped discovery records keep their dates and messages', async () => {
  const date = '2026-12-01'
  const login = await render({ value: 'long_time_no_login' }, [{ date }])
  const password = await render({ value: 'long_time_password' }, [{ date }])
  const message = await render({ value: 'account_deleted' }, [{ date, message: '<removed>' }])
  assert.match(login, /LastLoginTime: 2026-12-01/)
  assert.match(password, /LastChangeTime: 2026-12-01/)
  assert.match(message, /&lt;removed&gt;/)
})
