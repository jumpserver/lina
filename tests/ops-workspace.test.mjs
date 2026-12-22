import assert from 'node:assert/strict'
import test from 'node:test'
import {
  WORKSPACE_HEADER,
  applyWorkspaceHeader,
  getStoredWorkspaceId,
  getWorkspacePerms,
  mayBeMissingWorkspace,
  resolveCurrentWorkspace,
  sortWorkspaces,
  storeWorkspaceId
} from '../src/utils/jms/opsWorkspace.js'

const personal = { id: 'p', name: 'alice', type: { value: 'personal' }, my_role: { value: 'owner' } }
const team = (id, role, settings = {}) => ({
  id,
  name: `team-${id}`,
  type: { value: 'team' },
  my_role: role ? { value: role, label: role } : null,
  settings
})

test('only job center requests carry the selected workspace', () => {
  const ops = applyWorkspaceHeader({ url: '/api/v1/ops/jobs/', headers: {} }, 'ws-1')
  assert.equal(ops.headers[WORKSPACE_HEADER], 'ws-1')

  const absolute = applyWorkspaceHeader(
    { url: 'https://jms.example/api/v1/ops/jobs/?offset=20', headers: {} },
    'ws-1'
  )
  assert.equal(absolute.headers[WORKSPACE_HEADER], 'ws-1')

  const assets = applyWorkspaceHeader({ url: '/api/v1/assets/assets/', headers: {} }, 'ws-1')
  assert.equal(assets.headers[WORKSPACE_HEADER], undefined)
})

test('the personal workspace sends no header', () => {
  const config = applyWorkspaceHeader({ url: '/api/v1/ops/jobs/', headers: {} }, '')
  assert.equal(config.headers[WORKSPACE_HEADER], undefined)
})

test('requests can opt out of or override the workspace', () => {
  // Asset requests list the requester's own accounts, never the pool's.
  const optOut = applyWorkspaceHeader(
    { url: '/api/v1/ops/username-hints/', headers: { [WORKSPACE_HEADER]: 'x' }, workspace: false },
    'ws-1'
  )
  assert.equal(optOut.headers[WORKSPACE_HEADER], undefined)

  const explicit = applyWorkspaceHeader(
    { url: '/api/v1/ops/jobs/', headers: { [WORKSPACE_HEADER]: 'ws-2' } },
    'ws-1'
  )
  assert.equal(explicit.headers[WORKSPACE_HEADER], 'ws-2')
})

test('axios header objects are supported', () => {
  const values = new Map([[WORKSPACE_HEADER, 'x']])
  const headers = {
    get: (name) => values.get(name),
    delete: (name) => values.delete(name)
  }
  applyWorkspaceHeader({ url: '/api/v1/ops/jobs/', headers, workspace: false }, 'ws-1')
  assert.equal(values.has(WORKSPACE_HEADER), false)
})

test('a 404 is only suspicious for requests scoped to a team workspace', () => {
  const scoped = { response: { status: 404 }, config: { headers: { [WORKSPACE_HEADER]: 'w' } } }
  assert.equal(mayBeMissingWorkspace(scoped), true)
  assert.equal(mayBeMissingWorkspace({ response: { status: 404 }, config: { headers: {} } }), false)
  assert.equal(
    mayBeMissingWorkspace({ response: { status: 403 }, config: scoped.config }),
    false
  )
})

test('roles map to workspace capabilities', () => {
  const caps = (workspace) => {
    const { view, run, edit, stop, manage, quickRun } = getWorkspacePerms(workspace)
    return { view, run, edit, stop, manage, quickRun }
  }
  assert.deepEqual(caps(team('a', 'viewer')), {
    view: true,
    run: false,
    edit: false,
    stop: false,
    manage: false,
    quickRun: false
  })
  assert.deepEqual(caps(team('a', 'operator')), {
    view: true,
    run: true,
    edit: false,
    stop: false,
    manage: false,
    quickRun: false
  })
  assert.deepEqual(caps(team('a', 'maintainer')), {
    view: true,
    run: true,
    edit: true,
    stop: true,
    manage: false,
    quickRun: true
  })
  assert.equal(caps(team('a', 'owner')).manage, true)
  assert.equal(caps(team('a', null)).view, false)
})

test('operators quick run only when the workspace allows it', () => {
  assert.equal(getWorkspacePerms(team('a', 'operator', { allow_operator_quick_run: true })).quickRun, true)
  assert.equal(getWorkspacePerms(team('a', 'viewer', { allow_operator_quick_run: true })).quickRun, false)
})

test('the personal workspace belongs to its user', () => {
  const perms = getWorkspacePerms(personal)
  assert.equal(perms.isPersonal, true)
  assert.equal(perms.role, 'owner')
  assert.equal(perms.manage, true)
  assert.equal(perms.quickRun, true)
})

test('the selection falls back to the personal workspace', () => {
  const list = [team('a', 'viewer'), personal]
  assert.equal(resolveCurrentWorkspace(list, 'a').id, 'a')
  assert.equal(resolveCurrentWorkspace(list, 'gone').id, 'p')
  assert.equal(resolveCurrentWorkspace(list, '').id, 'p')
  assert.equal(getWorkspacePerms(resolveCurrentWorkspace([], 'gone')).isPersonal, true)
})

test('the personal workspace is listed first', () => {
  const sorted = sortWorkspaces([team('b', 'owner'), personal, team('a', 'viewer')])
  assert.deepEqual(
    sorted.map((item) => item.id),
    ['p', 'a', 'b']
  )
})

test('the selection is remembered per organization and survives broken storage', (t) => {
  const values = new Map()
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key)
    }
  })
  storeWorkspaceId('org-1', 'ws-1')
  assert.equal(getStoredWorkspaceId('org-1'), 'ws-1')
  assert.equal(getStoredWorkspaceId('org-2'), '')
  storeWorkspaceId('org-1', '')
  assert.equal(getStoredWorkspaceId('org-1'), '')

  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new Error('denied')
    }
  })
  assert.doesNotThrow(() => storeWorkspaceId('org-1', 'ws-1'))
  assert.equal(getStoredWorkspaceId('org-1'), '')
})
