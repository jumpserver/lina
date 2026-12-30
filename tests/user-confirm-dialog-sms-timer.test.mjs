import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'

const source = await readFile(
  new URL('../src/components/Apps/UserConfirmDialog/index.vue', import.meta.url),
  'utf8'
)
const { descriptor } = parse(source)
const script = descriptor.script.content
  .replace(/^import[\s\S]*?from\s+['"][^'"]+['"]$/gm, '')
  .replace('export default', 'return')

function createDialogHarness(axiosPost) {
  const timers = new Map()
  let nextTimerId = 1
  const fakeSetInterval = (fn) => {
    const id = nextTimerId++
    timers.set(id, fn)
    return id
  }
  const fakeClearInterval = (id) => {
    timers.delete(id)
  }

  const component = new Function(
    '_',
    'encryptPassword',
    'logout',
    'SettingsDialog',
    'SettingsSelect',
    'setInterval',
    'clearInterval',
    script
  )(
    { debounce: (fn) => fn },
    (value) => value,
    () => {},
    {},
    {},
    fakeSetInterval,
    fakeClearInterval
  )

  const messages = { success: [], error: [] }
  const context = {
    $t: (key) => key,
    $tc: (key) => key,
    $message: {
      success: (msg) => messages.success.push(msg),
      error: (msg) => messages.error.push(msg)
    },
    $axios: { post: axiosPost },
    $eventBus: { $on: () => {}, $off: () => {} },
    $log: { debug: () => {} },
    $nextTick: (cb) => cb(),
    $refs: {}
  }

  Object.assign(context, component.data.call(context))
  for (const [name, fn] of Object.entries(component.methods)) {
    context[name] = fn.bind(context)
  }
  context.deactivated = component.deactivated.bind(context)
  context.beforeUnmount = component.beforeUnmount.bind(context)
  context.subTypeSelected = 'sms'
  context.visible = true

  return {
    context,
    messages,
    timers,
    tick() {
      for (const fn of [...timers.values()]) {
        fn()
      }
    }
  }
}

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const flushMicrotasks = async () => {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

test('sendCode prevents duplicate in-flight requests, disables global flash error, and recovers on failure', async () => {
  const calls = []
  const req = deferred()
  const { context, messages, timers } = createDialogHarness((url, body, config) => {
    calls.push({ url, body, config })
    return req.promise
  })

  context.sendCode()
  context.sendCode()

  assert.equal(calls.length, 1)
  assert.deepEqual(calls[0], {
    url: '/api/v1/authentication/mfa/select/',
    body: { type: 'sms' },
    config: { disableFlashErrorMsg: true }
  })
  assert.equal(context.smsBtnDisabled, true)

  req.reject({ response: { data: { error: 'Please wait 45 seconds before sending' } } })
  await flushMicrotasks()

  assert.equal(context.smsBtnDisabled, false)
  assert.equal(context.smsBtnText, 'SendVerificationCode')
  assert.equal(timers.size, 0)
  assert.deepEqual(messages.error, ['Please wait 45 seconds before sending'])
})

test('sendCode recovers button state if $axios.post throws synchronously', () => {
  const { context, messages, timers } = createDialogHarness(() => {
    throw new Error('sync failure')
  })

  context.sendCode()

  assert.equal(context.smsBtnDisabled, false)
  assert.equal(context.smsBtnText, 'SendVerificationCode')
  assert.equal(timers.size, 0)
  assert.deepEqual(messages.error, ['FailedToSendVerificationCode'])
})

test('sendCode counts down and clears timer at zero', async () => {
  const { context, messages, timers, tick } = createDialogHarness(() => Promise.resolve())

  context.sendCode()
  await flushMicrotasks()

  assert.deepEqual(messages.success, ['VerificationCodeSent'])
  assert.equal(context.smsBtnDisabled, true)
  assert.equal(context.smsBtnText, 'Pending: 60')
  assert.equal(timers.size, 1)

  tick()
  assert.equal(context.smsBtnText, 'Pending: 59')

  for (let i = 0; i < 59; i += 1) {
    tick()
  }

  assert.equal(timers.size, 0)
  assert.equal(context.smsCodeTimer, null)
  assert.equal(context.smsBtnDisabled, false)
  assert.equal(context.smsBtnText, 'SendVerificationCode')
})

test('closing dialog clears active countdown and ignores in-flight resolve or reject', async () => {
  const activeHarness = createDialogHarness(() => Promise.resolve())
  activeHarness.context.sendCode()
  await flushMicrotasks()
  assert.equal(activeHarness.timers.size, 1)

  activeHarness.context.handleDialogClose()
  assert.equal(activeHarness.timers.size, 0)
  assert.equal(activeHarness.context.smsCodeTimer, null)
  assert.equal(activeHarness.context.smsBtnDisabled, false)
  assert.equal(activeHarness.context.smsBtnText, 'SendVerificationCode')

  activeHarness.tick()
  assert.equal(activeHarness.context.smsBtnText, 'SendVerificationCode')

  const pendingReject = deferred()
  const inFlightHarness = createDialogHarness(() => pendingReject.promise)
  inFlightHarness.context.sendCode()
  inFlightHarness.context.handleDialogClose()
  pendingReject.reject(new Error('late error'))
  await flushMicrotasks()

  assert.equal(inFlightHarness.timers.size, 0)
  assert.deepEqual(inFlightHarness.messages.error, [])
})

test('switching MFA subtype cancels in-flight resolve/reject and protects newer overlapping requests', async () => {
  const req1 = deferred()
  const req2 = deferred()
  const queue = [req1.promise, req2.promise]
  const { context, messages, timers } = createDialogHarness(() => queue.shift())

  context.sendCode()
  assert.equal(context.smsBtnDisabled, true)

  context.subTypeSelected = 'email'
  context.handleSubTypeChange('email')
  assert.equal(context.smsBtnDisabled, false)
  assert.equal(context.smsBtnText, 'SendVerificationCode')

  // Trigger a second sendCode in the new subtype before the first settles.
  context.sendCode()
  assert.equal(context.smsBtnDisabled, true)

  // Stale request from previous subtype rejects; must not unlock or flash error for active request.
  req1.reject({ response: { data: { error: 'stale sms error' } } })
  await flushMicrotasks()
  assert.equal(context.smsBtnDisabled, true)
  assert.deepEqual(messages.error, [])
  assert.equal(timers.size, 0)

  // Active request succeeds and starts its own countdown.
  req2.resolve()
  await flushMicrotasks()
  assert.equal(timers.size, 1)
  assert.equal(context.smsBtnText, 'Pending: 60')
  assert.deepEqual(messages.success, ['VerificationCodeSent'])
})

test('deactivated, beforeUnmount, and onSuccess clear timers and ignore stale responses', async () => {
  const originalWindow = globalThis.window
  globalThis.window = { removeEventListener: () => {} }
  try {
    const reqReject = deferred()
    const unmountHarness = createDialogHarness(() => reqReject.promise)
    unmountHarness.context.sendCode()
    unmountHarness.context.beforeUnmount()
    reqReject.reject(new Error('after unmount'))
    await flushMicrotasks()
    assert.equal(unmountHarness.timers.size, 0)
    assert.deepEqual(unmountHarness.messages.error, [])

    const deactivatedHarness = createDialogHarness(() => Promise.resolve())
    deactivatedHarness.context.sendCode()
    await flushMicrotasks()
    assert.equal(deactivatedHarness.timers.size, 1)
    deactivatedHarness.context.deactivated()
    assert.equal(deactivatedHarness.timers.size, 0)
    assert.equal(deactivatedHarness.context.smsCodeTimer, null)
    assert.equal(deactivatedHarness.context.smsBtnDisabled, false)
    assert.equal(deactivatedHarness.context.smsBtnText, 'SendVerificationCode')

    const reqInFlightSuccess = deferred()
    const successHarness = createDialogHarness(() => reqInFlightSuccess.promise)
    successHarness.context.sendCode()
    successHarness.context.onSuccess()
    reqInFlightSuccess.resolve()
    await flushMicrotasks()
    assert.equal(successHarness.timers.size, 0)
    assert.deepEqual(successHarness.messages.success, [])
    assert.equal(successHarness.context.smsBtnDisabled, false)
  } finally {
    globalThis.window = originalWindow
  }
})
