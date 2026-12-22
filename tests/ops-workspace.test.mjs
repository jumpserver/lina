import assert from 'node:assert/strict'
import test from 'node:test'
import {
  WORKSPACE_HEADER,
  applyWorkspaceHeader,
  assetRequestsUrl,
  getStoredWorkspaceId,
  getWorkspacePerms,
  isUserInList,
  isWorkspaceRoute,
  mayBeMissingWorkspace,
  memberCandidatesUrl,
  resolveCurrentWorkspace,
  responseCount,
  shouldShowApprovals,
  sortWorkspaces,
  storeWorkspaceId
} from '../src/utils/jms/opsWorkspace.js'
import {
  buildAutoApprovalRulePayload,
  buildGrantPayload,
  buildProcessPayload,
  buildWorkspacePayload,
  cleanWorkspaceAccounts,
  relatedIds
} from '../src/views/ops/Workspace/payloads.js'
import {
  buildPublishPayload,
  copiedTemplateRoute,
  copyPermission,
  libraryItemUrl
} from '../src/views/ops/Library/library.js'
import { formatUserNames } from '../src/views/ops/Workspace/components/assetPool.js'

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

test('only workbench pages send the workbench selection', () => {
  const on = (routePath) =>
    applyWorkspaceHeader({ url: '/api/v1/ops/workspaces/', headers: {} }, 'ws-1', { routePath })
  assert.equal(on('/workbench/ops/job').headers[WORKSPACE_HEADER], 'ws-1')
  assert.equal(on('/workbench/myassets/file-transfer').headers[WORKSPACE_HEADER], 'ws-1')
  // Administrators work on workspaces they may not belong to.
  assert.equal(on('/console/ops/workspaces').headers[WORKSPACE_HEADER], undefined)
  assert.equal(on('/settings/tasks').headers[WORKSPACE_HEADER], undefined)
  // Without a router (tests, early bootstrap) the selection still applies.
  assert.equal(on(undefined).headers[WORKSPACE_HEADER], 'ws-1')
  // An explicit header is kept on any page.
  const explicit = applyWorkspaceHeader(
    { url: '/api/v1/ops/jobs/', headers: { [WORKSPACE_HEADER]: 'ws-2' } },
    'ws-1',
    { routePath: '/console/ops/workspaces' }
  )
  assert.equal(explicit.headers[WORKSPACE_HEADER], 'ws-2')
  assert.equal(isWorkspaceRoute('/workbench'), false)
  assert.equal(isWorkspaceRoute(null), false)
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

test('approvers are matched by id', () => {
  assert.equal(isUserInList([{ id: 'u1' }, { id: 'u2' }], 'u2'), true)
  assert.equal(isUserInList(['u1'], 'u1'), true)
  assert.equal(isUserInList([{ id: 'u1' }], 'u3'), false)
  assert.equal(isUserInList(null, 'u1'), false)
  assert.equal(isUserInList([{ id: 'u1' }], ''), false)
})

test('pool accounts keep @ALL and plain usernames', () => {
  assert.deepEqual(cleanWorkspaceAccounts(['@ALL']), ['@ALL'])
  assert.deepEqual(cleanWorkspaceAccounts(['@SPEC', 'root', ' admin ', 'root']), ['root', 'admin'])
  // Markers of the shared account picker are not workspace accounts.
  assert.deepEqual(cleanWorkspaceAccounts(['@SPEC', '%tpl-1', '!guest', '@INPUT']), [])
  assert.deepEqual(cleanWorkspaceAccounts(['@ALL', '!guest']), ['@ALL'])
  assert.deepEqual(cleanWorkspaceAccounts(null), [])
})

test('related fields are sent as ids', () => {
  assert.deepEqual(relatedIds([{ id: 'a' }, { pk: 'b' }, { value: 'c' }, 'd', null, '']), [
    'a',
    'b',
    'c',
    'd'
  ])
  assert.deepEqual(relatedIds(undefined), [])
})

test('administrators add assets to a named workspace', () => {
  const payload = buildGrantPayload('ws-1', {
    assets: [{ id: 'a1' }],
    nodes: ['n1'],
    accounts: ['@SPEC', 'root'],
    actions: [{ value: 'execute', label: 'Execute' }, 'upload'],
    date_expired: '',
    comment: undefined
  })
  assert.deepEqual(payload, {
    workspace: 'ws-1',
    assets: ['a1'],
    nodes: ['n1'],
    accounts: ['root'],
    actions: ['execute', 'upload'],
    date_expired: null,
    comment: ''
  })
})

test('only approvals change the expiration', () => {
  assert.deepEqual(buildProcessPayload('reject', { comment: ' no ', date_expired: 'x' }), {
    comment: 'no'
  })
  assert.deepEqual(buildProcessPayload('approve', { comment: '', date_expired: '' }), {
    comment: '',
    date_expired: null
  })
  assert.deepEqual(
    buildProcessPayload('approve', { comment: 'ok', date_expired: '2027-01-01T00:00:00.000Z' }),
    { comment: 'ok', date_expired: '2027-01-01T00:00:00.000Z' }
  )
})

test('owners are only sent when a workspace is created', () => {
  const value = {
    name: 'ops',
    owners: [{ id: 'u1' }],
    asset_approvers: ['u2'],
    allow_operator_quick_run: true
  }
  const created = buildWorkspacePayload(value, { create: true })
  assert.deepEqual(created.owners, ['u1'])
  assert.deepEqual(created.asset_approvers, ['u2'])
  assert.deepEqual(created.settings, { allow_operator_quick_run: true })
  assert.equal(created.is_active, true)
  const updated = buildWorkspacePayload({ ...value, is_active: false })
  assert.equal('owners' in updated, false)
  assert.equal(updated.is_active, false)
})

test('automatic approval rules send ids, usernames and action values', () => {
  const payload = buildAutoApprovalRulePayload({
    name: 'r',
    users: { type: 'all' },
    workspaces: [{ id: 'w1' }],
    accounts: ['@SPEC', 'root'],
    actions: [{ value: 'execute' }],
    max_days: ''
  })
  assert.deepEqual(payload.users, { type: 'all' })
  assert.deepEqual(payload.workspaces, ['w1'])
  assert.deepEqual(payload.accounts, ['root'])
  assert.deepEqual(payload.actions, ['execute'])
  assert.equal(payload.max_days, null)
  assert.equal(buildAutoApprovalRulePayload({ max_days: 7 }).max_days, 7)
})

test('templates are published by type and id', () => {
  const adhoc = { id: 'a1', name: 'disk usage', comment: 'df -h' }
  assert.deepEqual(buildPublishPayload('adhoc', adhoc), {
    resource_type: 'adhoc',
    resource_id: 'a1',
    name: 'disk usage',
    comment: 'df -h'
  })
  assert.deepEqual(buildPublishPayload('playbook', adhoc, { name: ' nginx ', comment: '' }), {
    resource_type: 'playbook',
    resource_id: 'a1',
    name: 'nginx',
    comment: ''
  })
  assert.throws(() => buildPublishPayload('job', adhoc))
})

test('copies open the new template of the current workspace', () => {
  assert.equal(libraryItemUrl('i1'), '/api/v1/ops/library-items/i1/')
  assert.equal(libraryItemUrl('i1', 'copy'), '/api/v1/ops/library-items/i1/copy/')
  assert.deepEqual(copiedTemplateRoute({ id: 'n1', resource_type: 'adhoc' }), {
    name: 'AdhocDetail',
    params: { id: 'n1' }
  })
  assert.deepEqual(copiedTemplateRoute({ id: 'n2', resource_type: 'playbook' }), {
    name: 'PlaybookDetail',
    params: { id: 'n2' }
  })
  assert.equal(copiedTemplateRoute(null), null)
  assert.equal(copyPermission({ resource_type: { value: 'playbook' } }), 'ops.add_playbook')
  assert.equal(copyPermission({ resource_type: 'adhoc' }), 'ops.add_adhoc')
})

test('asset request lists are filtered by the backend', () => {
  assert.equal(assetRequestsUrl(), '/api/v1/ops/workspace-asset-requests/')
  assert.equal(
    assetRequestsUrl({ workspaceId: 'w1', applicantId: 'u1', status: 'pending' }),
    '/api/v1/ops/workspace-asset-requests/?workspace=w1&applicant=u1&status=pending'
  )
  // Requests to approve span workspaces the approver may not belong to.
  assert.equal(
    assetRequestsUrl({ approvable: true, workspaceId: 'w1', status: 'approved' }),
    '/api/v1/ops/workspace-asset-requests/?approvable=1'
  )
  assert.equal(
    assetRequestsUrl({ approvable: true, limit: 1 }),
    '/api/v1/ops/workspace-asset-requests/?approvable=1&limit=1'
  )
})

test('the approvals entry follows the permission or the pending count', () => {
  assert.equal(responseCount({ count: 3, results: [{}] }), 3)
  assert.equal(responseCount([{}, {}]), 2)
  assert.equal(responseCount(null), 0)
  assert.equal(shouldShowApprovals({ hasPerm: true, count: 0 }), true)
  assert.equal(shouldShowApprovals({ hasPerm: false, count: 2 }), true)
  assert.equal(shouldShowApprovals({ hasPerm: false, count: 0 }), false)
  // Not counted yet.
  assert.equal(shouldShowApprovals({ hasPerm: false, count: null }), false)
})

test('related users are listed by name and username', () => {
  assert.equal(
    formatUserNames([
      { id: '1', name: 'Alice', username: 'alice' },
      { id: '2', name: 'bob', username: 'bob' },
      { id: '3', username: 'carol' }
    ]),
    'Alice(alice), bob, carol'
  )
  assert.equal(formatUserNames(undefined), '')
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
