import assert from 'node:assert/strict'
import test from 'node:test'
import {
  WORKSPACE_HEADER,
  applyWorkspaceHeader,
  getStoredWorkspaceId,
  getWorkspacePerms,
  mayBeMissingWorkspace,
  memberCandidatesUrl,
  resolveCurrentWorkspace,
  sortWorkspaces,
  storeWorkspaceId
} from '../src/utils/jms/opsWorkspace.js'

const ALL_ACTIONS = ['view', 'run', 'edit', 'stop', 'manage']
const personal = {
  id: 'p',
  name: 'alice',
  type: { value: 'personal' },
  my_role: { value: 'owner' },
  my_actions: ALL_ACTIONS,
  can_quick_run: true
}
// What the backend returns for each role (WORKSPACE_ROLE_ACTIONS in apps/ops/const.py).
const ROLE_ACTIONS = {
  viewer: ['view'],
  operator: ['view', 'run'],
  maintainer: ['view', 'run', 'edit', 'stop'],
  owner: ALL_ACTIONS
}
const team = (id, role, { canQuickRun, actions } = {}) => ({
  id,
  name: `team-${id}`,
  type: { value: 'team' },
  my_role: role ? { value: role, label: role } : null,
  my_actions: actions || ROLE_ACTIONS[role] || [],
  can_quick_run: canQuickRun ?? ['owner', 'maintainer'].includes(role)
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

test('capabilities come from the backend actions', () => {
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
  assert.deepEqual(getWorkspacePerms(team('a', 'operator')).actions, ['view', 'run'])
})

test('the role is not used to guess actions', () => {
  // Organization administrators manage workspaces they have no role in.
  const admin = getWorkspacePerms(team('a', null, { actions: ['view', 'manage'] }))
  assert.equal(admin.role, '')
  assert.equal(admin.manage, true)
  assert.equal(admin.edit, false)
  // An inactive workspace grants nothing, whatever the role says.
  assert.equal(getWorkspacePerms(team('a', 'owner', { actions: [] })).view, false)
  // Missing fields mean no capability.
  assert.equal(getWorkspacePerms({ type: { value: 'team' } }).view, false)
  // Choice objects are accepted too.
  assert.equal(getWorkspacePerms(team('a', null, { actions: [{ value: 'run' }] })).run, true)
})

test('operators quick run only when the backend allows it', () => {
  assert.equal(getWorkspacePerms(team('a', 'operator', { canQuickRun: true })).quickRun, true)
  assert.equal(getWorkspacePerms(team('a', 'viewer')).quickRun, false)
})

test('the personal workspace belongs to its user', () => {
  const perms = getWorkspacePerms(personal)
  assert.equal(perms.isPersonal, true)
  assert.equal(perms.role, 'owner')
  assert.equal(perms.manage, true)
  assert.equal(perms.quickRun, true)
  // Before the workspace list loads.
  const placeholder = getWorkspacePerms(resolveCurrentWorkspace([], ''))
  assert.equal(placeholder.isPersonal, true)
  assert.equal(placeholder.edit, true)
  assert.equal(placeholder.quickRun, true)
})

test('member candidates are listed by the workspace', () => {
  assert.equal(
    memberCandidatesUrl('ws-1'),
    '/api/v1/ops/my-workspaces/ws-1/member-candidates/?type=user'
  )
  assert.equal(
    memberCandidatesUrl('ws-1', 'user_group'),
    '/api/v1/ops/my-workspaces/ws-1/member-candidates/?type=user_group'
  )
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
