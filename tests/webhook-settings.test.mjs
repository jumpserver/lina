import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import {
  subscriptionCategories,
  subscriptionEvents
} from '../src/views/settings/Msg/Subscribe/events.js'
import {
  ALL_EVENTS,
  PING_EVENT,
  subscriptionCodes
} from '../src/views/settings/Msg/Webhook/const.js'

const t = (key) => key
const base = new URL('../src/views/settings/Msg/Webhook/', import.meta.url)

async function load(file, dependencies) {
  const source = await readFile(new URL(file, base), 'utf8')
  const script = parse(source)
    .descriptor.script.content.replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*$/gm, '')
    .replace('export default', 'return')
  return new Function(...Object.keys(dependencies), script)(...Object.values(dependencies))
}

const events = [
  { value: PING_EVENT, label: 'Test', category: 'webhook', category_label: 'Webhook' },
  { value: 'user.mfa.reset', label: 'MFA reset', category: 'user', category_label: 'User' },
  { value: 'session.started', label: 'Started', category: 'session', category_label: 'Session' },
  { value: 'session.finished', label: 'Finished', category: 'session', category_label: 'Session' }
]
const selector = await load('fields/EventSelect.vue', {
  BasicTree: {},
  ALL_EVENTS,
  PING_EVENT,
  getWebhookMetadata: async () => ({ events })
})

async function eventSelector(value) {
  const vm = {
    ...selector.data(),
    ...selector.methods,
    value,
    $t: t,
    $emit(name, codes) {
      assert.equal(name, 'input')
      this.value = codes
    }
  }
  for (const [key, get] of Object.entries(selector.computed)) {
    Object.defineProperty(vm, key, { get })
  }
  await selector.created.call(vm)
  return vm
}

test('the webhook alert has a searchable description only for licensed subscriptions', () => {
  assert.equal(subscriptionEvents(t, false).WebhookDisabledMessage, undefined)
  const alert = subscriptionEvents(t, true).WebhookDisabledMessage
  assert.equal(subscriptionCategories(t)[alert.category], 'Webhooks.Webhook')
  assert.equal(alert.name, 'SubscriptionSettings.WebhookAutoDisabled')
  assert.equal(alert.description, 'SubscriptionSettings.WebhookAutoDisabledHelp')
})

test('the webhook form groups delivery details with events and activation with comments', async () => {
  const page = await load('WebhookCreateUpdate.vue', {
    GenericCreateUpdatePage: {},
    EventSelect: selector,
    JsonEditor: {},
    HeadersInput: {},
    WriteOnlyInput: {},
    WEBHOOK_URL: '/webhooks/',
    markRaw: (component) => component,
    subscriptionCodes
  })
  const vm = { $t: t }
  Object.assign(vm, page.data.call(vm))
  assert.equal(vm.initial.is_active, true)
  assert.deepEqual(
    vm.fields.map(([title]) => title),
    ['Basic', 'Webhooks.Request', 'Webhooks.EventSubscriptions', 'Other']
  )
  assert.deepEqual(vm.fields[0][1], ['name'])
  assert.deepEqual(vm.fields[2][1], ['events', 'include_details'])
  assert.deepEqual(vm.fields[3][1], ['is_active', 'comment'])
  const saved = vm.afterGetFormValue({ id: '1', events: [PING_EVENT, 'session.started'] })
  assert.deepEqual(saved.events, ['session.started'])
})

test('the tree omits test pings and opens categories with saved event codes', async () => {
  const vm = await eventSelector(['session.started'])
  const [root] = vm.tree
  assert.deepEqual(
    root.children.map((group) => group.label),
    ['User', 'Session']
  )
  const sessions = root.children[1]
  assert.deepEqual(vm.expandedGroups, [sessions.value])
  assert.deepEqual(
    sessions.children.map((leaf) => leaf.value),
    ['session.started', 'session.finished']
  )
  assert.equal(sessions.children[0].label, 'Started (session.started)')
})

test('selecting every current leaf stays explicit and survives a switch to all future events', async () => {
  const vm = await eventSelector([ALL_EVENTS])
  vm.changeMode('selected')
  assert.deepEqual(vm.selected, [])
  const codes = vm.groups.flatMap((group) => group.children.map((leaf) => leaf.value))
  vm.emitValue(codes)
  assert.equal(vm.mode, 'selected')
  assert.deepEqual(vm.expandedGroups, [])
  vm.changeMode('all')
  assert.deepEqual(vm.selected, ['*'])
  vm.changeMode('selected')
  assert.deepEqual(vm.selected, ['user.mfa.reset', 'session.started', 'session.finished'])
})
