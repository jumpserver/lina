import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createMemoryHistory, createRouter, isNavigationFailure } from 'vue-router'
import { createSettingsLeaveGuard } from '../src/components/Settings/leaveGuard.js'

function setup() {
  const events = []
  let decision = 'stay'
  const guard = createSettingsLeaveGuard(async () => {
    events.push('confirm')
    return decision === 'discard'
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:page', component: {} }]
  })
  router.beforeEach((to, from) => {
    if (to.path !== from.path || guard.changesTab(to.query, from.query)) {
      return guard.canLeave(to)
    }
  })
  router.afterEach(guard.afterNavigation)
  return {
    events,
    router,
    edit: (id) =>
      guard.register({
        changesTab: (query) => (query.tab || 'Email') !== 'Email',
        locate: () => events.push('locate ' + id),
        discard: () => events.push('discard ' + id)
      }),
    allowDiscard: () => {
      decision = 'discard'
    }
  }
}

test('staying locates the dirty card, then Cancel or a successful save allows navigation', async () => {
  const { router, events, edit } = setup()
  await router.push('/notification')
  const clean = edit('email')
  await router.push('/notification?tab=Email')
  await router.push('/notification?tab=Email&drawer=test')
  assert.deepEqual(events, [])
  assert.ok(isNavigationFailure(await router.push('/notification?tab=SMS')))
  assert.equal(router.currentRoute.value.query.tab, 'Email')
  assert.deepEqual(events, ['confirm', 'locate email'])
  clean()
  await router.push('/basic')
  assert.equal(router.currentRoute.value.path, '/basic')
  assert.equal(events.length, 2)
})

test('Keep editing prompts again for the same menu item without another edit', async () => {
  const { router, events, edit, allowDiscard } = setup()
  await router.push('/basic')
  edit('site')
  for (let attempt = 0; attempt < 2; attempt++) {
    assert.ok(isNavigationFailure(await router.push('/orgs')))
    assert.equal(router.currentRoute.value.path, '/basic')
    assert.deepEqual(events.splice(0), ['confirm', 'locate site'])
  }
  allowDiscard()
  await router.push('/orgs')
  assert.equal(router.currentRoute.value.path, '/orgs')
  assert.deepEqual(events, ['confirm', 'discard site'])
})

test('a redirect to the default tab shares only the current discard decision', async () => {
  const { router, events, edit, allowDiscard } = setup()
  await router.push('/basic')
  edit('site')
  router.beforeResolve((to) => {
    if (to.path === '/auth' && !to.query.tab) return '/auth?tab=Integration'
  })
  assert.ok(isNavigationFailure(await router.push('/auth')))
  allowDiscard()
  await router.push('/auth')
  assert.equal(router.currentRoute.value.fullPath, '/auth?tab=Integration')
  assert.deepEqual(events, ['confirm', 'locate site', 'confirm', 'discard site'])
})

test('discard only after successful navigation, once for all active forms', async () => {
  const { router, events, edit, allowDiscard } = setup()
  await router.push('/notification')
  edit('first')
  edit('second')
  const release = edit('inactive')
  release()
  allowDiscard()
  const stop = router.beforeResolve(() => false)
  assert.ok(isNavigationFailure(await router.push('/basic')))
  assert.deepEqual(events, ['confirm'])
  stop()
  await router.push('/notification?tab=SMS')
  assert.deepEqual(events, ['confirm', 'confirm', 'discard first', 'discard second'])
})

test('only one prompt opens and an unmounted form is never reset', async () => {
  const { promise, resolve } = Promise.withResolvers()
  let prompts = 0
  const guard = createSettingsLeaveGuard(() => {
    prompts++
    return promise
  })
  const release = guard.register({ discard: () => assert.fail('stale form') })
  const to = {}
  const pending = guard.canLeave(to)
  assert.equal(await guard.canLeave({}), false)
  assert.equal(prompts, 1)
  resolve(true)
  assert.equal(await pending, true)
  release()
  guard.afterNavigation(to)
  assert.equal(guard.hasChanges(), false)
})
