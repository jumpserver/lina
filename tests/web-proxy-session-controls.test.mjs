import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import { getSessionMonitorUrl } from '../src/utils/sessionMonitor.js'

const utilsSource = await readFile(new URL('../src/utils/jms/index.js', import.meta.url), 'utf8')
const IsSupportPauseSessionType = new Function(
  `${utilsSource
    .replace(/^import .*$/gm, '')
    .replace(/^export \{.*$/gm, '')
    .replaceAll('export function ', 'function ')}\nreturn IsSupportPauseSessionType`
)()

async function loadComponent(path, dependencies) {
  const source = await readFile(new URL(`../src/${path}`, import.meta.url), 'utf8')
  const { descriptor } = parse(source)
  return new Function(
    'getSessionMonitorUrl',
    ...Object.keys(dependencies),
    descriptor.script.content.replace(/^import .*$/gm, '').replace('export default', 'return')
  )(getSessionMonitorUrl, ...Object.values(dependencies))
}

const online = await loadComponent('views/sessions/SessionList/OnlineList.vue', {
  BaseList: {},
  IsSupportPauseSessionType
})
const detail = await loadComponent('views/sessions/SessionDetail/SessionDetailInfo.vue', {
  TwoCol: {},
  DetailCard: {},
  QuickActions: {}
})
const ticket = await loadComponent('views/tickets/components/Session.vue', {
  IBox: {},
  Drawer: {},
  IsSupportPauseSessionType
})

test('session monitors keep the deployment prefix across the list, detail and ticket views', (t) => {
  const previous = globalThis.window
  const open = t.mock.fn()
  globalThis.window = { open }
  t.after(() => {
    if (previous === undefined) delete globalThis.window
    else globalThis.window = previous
  })

  const session = { id: 'live', type: { value: 'normal' }, can_join: true, org_id: 'org' }
  const context = { session, $t: (key) => key, $hasPerm: () => true }
  const join = online.data.call(context).extraActions.find((action) => action.name === 'join')
  const monitor = detail.computed.onlineSessionActions
    .call(context)
    .find((action) => action.title === 'SessionMonitor')

  for (const [path, configured, prefix] of [
    ['/ui/', undefined, ''],
    ['/site/test/ui/', undefined, '/site/test'],
    ['/site/test/ui', undefined, '/site/test'],
    ['/site/test/ui/', '/site/test/', '/site/test'],
    ['/ui/', '/configured', '/configured']
  ]) {
    window.location = new URL(path + '?source=list#/audit/sessions', 'https://example.test:19444')
    window.__BASE_PATH__ = configured
    open.mock.resetCalls()
    join.callback({ row: session })
    monitor.callbacks.click()
    ticket.methods.onMonitor.call({ session, object: { id: 'ticket' } })

    const expected = window.location.origin + prefix + '/luna/monitor/live'
    const urls = open.mock.calls.map(({ arguments: [url] }) => new URL(url, window.location).href)
    assert.deepEqual(urls, [expected, expected, expected + '?ticket_id=ticket&oid=org'])
  }
})

for (const terminal of ['razor', 'nec']) {
  test(`${terminal} desktops support pause and resume with the existing control permission`, () => {
    const row = { terminal: { type: terminal }, type: { value: 'normal' }, is_locked: false, can_join: true }
    const context = { $t: (key) => key, $hasPerm: () => true }
    const actions = online.data.call(context).extraActions
    const pause = actions.find((action) => action.name === 'pause')
    const resume = actions.find((action) => action.name === 'resume')
    assert.equal(pause.can({ row }), true)
    assert.equal(resume.can({ row }), true)
    assert.ok(ticket.computed.supportedLock.call({ session: { type: 'normal', terminal_type: terminal } }))
    assert.equal(pause.has({ row }), true)
    assert.equal(resume.has({ row }), false)
    row.is_locked = true
    assert.equal(pause.has({ row }), false)
    assert.equal(resume.has({ row }), true)
    context.$hasPerm = () => false
    assert.equal(pause.can({ row }), false)
    assert.equal(resume.can({ row }), false)
  })
}

test('Magnus pause and resume require a normal session and the existing session-control permission', () => {
  const row = { terminal: { type: 'magnus' }, type: { value: 'normal' }, is_locked: false }
  const context = { $t: (key) => key, $hasPerm: (perm) => perm === 'terminal.terminate_session' }
  const actions = online.data.call(context).extraActions
  const pause = actions.find((action) => action.name === 'pause')
  const resume = actions.find((action) => action.name === 'resume')
  assert.ok(pause.can({ row }) && pause.has({ row }))
  assert.ok(!resume.has({ row }))
  row.is_locked = true
  assert.ok(resume.can({ row }) && resume.has({ row }) && !pause.has({ row }))
  context.$hasPerm = () => false
  assert.ok(!pause.can({ row }) && !resume.can({ row }))
  assert.ok(ticket.computed.supportedLock.call({ session: { type: 'normal', terminal_type: 'magnus', is_finished: false } }))
})

test('only live Koko database workbenches support pause and resume in both views', () => {
  const context = { $t: (key) => key, $hasPerm: (perm) => perm === 'terminal.terminate_session' }
  const controls = online.data.call(context).extraActions.filter(({ name }) =>
    ['pause', 'resume'].includes(name)
  )
  assert.equal(controls.length, 2)
  for (const [terminal, finished, expected] of [
    ['koko', false, true],
    ['koko', true, false],
    ['lion', false, false]
  ]) {
    const row = { terminal: { type: terminal }, type: { value: 'db_workbench' }, is_finished: finished }
    for (const control of controls) assert.equal(control.can({ row }), expected)
    const session = { terminal_type: terminal, type: 'db_workbench', is_finished: finished }
    assert.equal(ticket.computed.supportedLock.call({ session }), expected)
  }
  context.$hasPerm = () => false
  const row = { terminal: { type: 'koko' }, type: { value: 'db_workbench' } }
  for (const control of controls) assert.equal(control.can({ row }), false)
})

test('built-in browser controls are disabled while HTTP(S) remote apps retain theirs', () => {
  for (const terminal of ['koko', 'lion']) {
    for (const protocol of ['http', 'https']) {
      for (const type of ['web_proxy', 'normal']) {
        const supported = type === 'normal'
        const session = {
          id: 'session',
          protocol,
          terminal: { type: terminal },
          type: { value: type },
          can_join: supported,
          can_terminate: true,
          is_locked: false
        }
        const context = {
          $t: (key) => key,
          $hasPerm: () => true,
          canTerminateSessions: (rows) => rows.every((row) => row.can_terminate),
          session
        }
        const actions = online.data.call(context).extraActions
        for (const name of ['pause', 'resume', 'join']) {
          assert.equal(
            actions.find((action) => action.name === name).can({ row: session }),
            supported
          )
        }
        assert.equal(
          actions.find((action) => action.name === 'terminate').can({ row: session }),
          true
        )
        const quickActions = detail.computed.onlineSessionActions.call(context)
        assert.equal(quickActions[0].attrs.disabled, false)
        assert.equal(quickActions[1].attrs.disabled, !supported)

        assert.equal(ticket.computed.supportedLock.call({
          session: { terminal_type: terminal, type, is_finished: false }
        }), supported)
      }
    }
  }
})
