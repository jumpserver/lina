import assert from 'node:assert/strict'
import test from 'node:test'
import {
  WORKSPACE_HEADER,
  applyWorkspaceHeader,
  assetRequestsUrl,
  getWorkspacePerms,
  isJobConsolePath,
  isUserInList,
  legacyJobCenterLocation,
  legacyConsoleOpsLocation,
  mayBeMissingWorkspace,
  memberCandidatesUrl,
  normalizeWorkspaceRef,
  resolveCurrentWorkspace,
  resolveWorkspaceRef,
  responseCount,
  shouldShowApprovals,
  sortWorkspaces,
  workspaceFromLocation,
  workspaceHeaderForRoute,
  opsSettings,
  opsSettingsPatch,
  workspaceLookupResult,
  workspaceLookupStatus,
  workspaceRef,
  workspaceStorageKey,
  workspaceSwitchPath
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
  copyPermissions,
  itemFiles,
  itemParameters,
  itemRequires,
  libraryFileUrl,
  resourceTypeOf,
  revisionKind,
  copyTargets,
  defaultCopyTarget,
  libraryCopyRequest,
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
  capabilities: { ops: { quick_run: true } }
}
// What the backend returns for each role (the workspace role actions of the workspaces app).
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
  capabilities: { ops: { quick_run: canQuickRun ?? ['owner', 'maintainer'].includes(role) } }
})

test('only job center and workspaces requests carry the workspace', () => {
  const ops = applyWorkspaceHeader({ url: '/api/v1/ops/job-templates/', headers: {} }, 'ws-1')
  assert.equal(ops.headers[WORKSPACE_HEADER], 'ws-1')

  const absolute = applyWorkspaceHeader(
    { url: 'https://jms.example/api/v1/ops/job-templates/?offset=20', headers: {} },
    'ws-1'
  )
  assert.equal(absolute.headers[WORKSPACE_HEADER], 'ws-1')

  // The pool and the current workspace are resolved from the header too.
  for (const url of [
    '/api/v1/workspaces/pool-assets/?action=upload',
    '/api/v1/workspaces/my-workspaces/current/'
  ]) {
    assert.equal(applyWorkspaceHeader({ url, headers: {} }, 'ws-1').headers[WORKSPACE_HEADER], 'ws-1')
  }

  const assets = applyWorkspaceHeader({ url: '/api/v1/assets/assets/', headers: {} }, 'ws-1')
  assert.equal(assets.headers[WORKSPACE_HEADER], undefined)
})

test('the personal workspace sends no header', () => {
  const config = applyWorkspaceHeader({ url: '/api/v1/ops/job-templates/', headers: {} }, '')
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
    { url: '/api/v1/ops/job-templates/', headers: { [WORKSPACE_HEADER]: 'ws-2' } },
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
  applyWorkspaceHeader({ url: '/api/v1/ops/job-templates/', headers, workspace: false }, 'ws-1')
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
  const placeholder = getWorkspacePerms(resolveWorkspaceRef([], 'personal'))
  assert.equal(placeholder.isPersonal, true)
  assert.equal(placeholder.edit, true)
  assert.equal(placeholder.quickRun, true)
})

test('member candidates are listed by the workspace', () => {
  assert.equal(
    memberCandidatesUrl('ws-1'),
    '/api/v1/workspaces/my-workspaces/ws-1/member-candidates/?type=user'
  )
  assert.equal(
    memberCandidatesUrl('ws-1', 'user_group'),
    '/api/v1/workspaces/my-workspaces/ws-1/member-candidates/?type=user_group'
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

test('asset grants keep selected assets and ignore picker nodes', () => {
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

test('owners and slugs are only sent when a workspace is created', () => {
  const value = {
    slug: 'prod-ops',
    name: 'ops',
    owners: [{ id: 'u1' }],
    asset_approvers: ['u2'],
    allow_operator_quick_run: true
  }
  const created = buildWorkspacePayload(value, { create: true })
  assert.equal(created.slug, 'prod-ops')
  assert.deepEqual(created.owners, ['u1'])
  assert.deepEqual(created.asset_approvers, ['u2'])
  // Settings are namespaced by feature.
  assert.deepEqual(created.settings, { ops: { allow_operator_quick_run: true } })
  assert.equal(created.is_active, true)
  const updated = buildWorkspacePayload({ ...value, is_active: false })
  assert.equal('slug' in updated, false)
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

test('templates are published by type, id and revision', () => {
  const script = { id: 'a1', name: 'disk usage', comment: 'df -h' }
  assert.deepEqual(buildPublishPayload('script', script), {
    resource_type: 'script',
    resource_id: 'a1',
    name: 'disk usage',
    comment: 'df -h'
  })
  assert.deepEqual(
    buildPublishPayload('project', script, { name: ' nginx ', comment: '', revision: 2 }),
    { resource_type: 'project', resource_id: 'a1', name: 'nginx', comment: '', revision: 2 }
  )
  // No revision (or "latest") publishes the latest published one.
  assert.equal('revision' in buildPublishPayload('job_template', script, { revision: null }), false)
  assert.throws(() => buildPublishPayload('adhoc', script))
  assert.equal(revisionKind('job_template'), 'jobTemplate')
  assert.equal(revisionKind('playbook'), 'project')
})

test('market items read the new and the old resource names', () => {
  assert.equal(resourceTypeOf({ resource_type: { value: 'adhoc' } }), 'script')
  assert.equal(resourceTypeOf({ resource_type: 'playbook' }), 'project')
  assert.equal(resourceTypeOf({ resource_type: 'job_template' }), 'job_template')
  assert.deepEqual(itemParameters({ content: { variables: [{ var_name: 'a' }] } }), [{ var_name: 'a' }])
  assert.deepEqual(itemParameters({ content: { parameters: [{ var_name: 'b' }] } }), [{ var_name: 'b' }])
  assert.deepEqual(itemFiles({ content: { files: ['main.yml'] } }), ['main.yml'])
  assert.deepEqual(itemFiles({ content: { project: { files: ['site.yml'] } } }), ['site.yml'])
  assert.deepEqual(itemFiles({ content: {} }), [])
  assert.equal(
    libraryFileUrl('i1', 'roles/a b.yml'),
    '/api/v1/ops/library-items/i1/file/?path=roles%2Fa+b.yml'
  )
})

test('job template items say what a copy has to set up', () => {
  assert.equal(itemRequires({ resource_type: 'script', content: {} }), null)
  const requires = itemRequires({
    resource_type: 'job_template',
    content: {
      requires: {
        groups: ['web'],
        target_group: '',
        inventory: 'prod',
        variable_sets: ['base'],
        credentials: [{ name: 'api', kind: 'generic' }]
      }
    }
  })
  assert.deepEqual(requires, {
    groups: ['web'],
    targetGroup: '',
    inventory: 'prod',
    variableSets: ['base'],
    credentials: [{ name: 'api', kind: 'generic' }],
    empty: false
  })
  assert.equal(itemRequires({ resource_type: 'job_template', content: {} }).empty, true)
})

test('copies go to the chosen workspace and open there', () => {
  assert.equal(libraryItemUrl('i1'), '/api/v1/ops/library-items/i1/')
  assert.equal(libraryItemUrl('i1', 'copy'), '/api/v1/ops/library-items/i1/copy/')
  const target = team('t1', 'maintainer')
  // The header names the target, whatever page the market is opened on.
  assert.deepEqual(libraryCopyRequest({ id: 'i1' }, { workspace: target, name: ' deploy ' }), {
    url: '/api/v1/ops/library-items/i1/copy/',
    data: { name: 'deploy' },
    config: { headers: { [WORKSPACE_HEADER]: 't1' } }
  })
  // The personal workspace is named by its id too; before the list loads, by no header.
  assert.deepEqual(libraryCopyRequest({ id: 'i1' }, { workspace: personal, name: 'x' }).config, {
    headers: { [WORKSPACE_HEADER]: 'p' }
  })
  assert.deepEqual(libraryCopyRequest({ id: 'i1' }, { workspace: null, name: 'x' }).config, {
    workspace: false
  })
  // `?workspace=` switches to the target workspace.
  assert.deepEqual(copiedTemplateRoute({ id: 'n1', resource_type: 'script' }, target), {
    name: 'AdhocDetail',
    params: { id: 'n1' },
    query: { workspace: 't1' }
  })
  assert.deepEqual(copiedTemplateRoute({ id: 'n2', resource_type: 'project' }, personal), {
    name: 'PlaybookDetail',
    params: { id: 'n2' },
    query: { workspace: 'personal' }
  })
  assert.equal(copiedTemplateRoute({ id: 'n3', resource_type: 'job_template' }, target).name, 'JobDetail')
  assert.equal(copiedTemplateRoute(null, target), null)
  assert.deepEqual(copyPermissions({ resource_type: { value: 'playbook' } }), ['ops.add_project'])
  assert.deepEqual(copyPermissions({ resource_type: 'script' }), ['ops.add_script'])
  // Job templates create their script or project too.
  const projectTemplate = { resource_type: 'job_template', content: { project: { name: 'p' } } }
  assert.deepEqual(copyPermissions(projectTemplate), ['ops.add_jobtemplate', 'ops.add_project'])
  assert.deepEqual(copyPermissions({ resource_type: 'job_template', content: {} }), ['ops.add_jobtemplate'])
})

test('templates are copied into workspaces where the user edits', () => {
  const list = [personal, team('a', 'viewer'), team('b', 'maintainer'), team('c', 'owner')]
  const targets = copyTargets(list)
  assert.deepEqual(
    targets.map((item) => item.id),
    ['p', 'b', 'c']
  )
  // The current workspace, by ref or id, else the personal one.
  assert.equal(defaultCopyTarget(targets, 'c').id, 'c')
  assert.equal(defaultCopyTarget(targets, 'personal').id, 'p')
  assert.equal(defaultCopyTarget(targets, 'a').id, 'p')
  assert.equal(defaultCopyTarget(targets, '').id, 'p')
  assert.equal(defaultCopyTarget([team('b', 'owner')], '').id, 'b')
  assert.equal(defaultCopyTarget([], 'b'), null)
})

test('asset request lists are filtered by the backend', () => {
  assert.equal(assetRequestsUrl(), '/api/v1/workspaces/asset-requests/')
  assert.equal(
    assetRequestsUrl({ workspaceId: 'w1', applicantId: 'u1', status: 'pending' }),
    '/api/v1/workspaces/asset-requests/?workspace=w1&applicant=u1&status=pending'
  )
  // Requests to approve span workspaces the approver may not belong to.
  assert.equal(
    assetRequestsUrl({ approvable: true, workspaceId: 'w1', status: 'approved' }),
    '/api/v1/workspaces/asset-requests/?approvable=1'
  )
  assert.equal(
    assetRequestsUrl({ approvable: true, limit: 1 }),
    '/api/v1/workspaces/asset-requests/?approvable=1&limit=1'
  )
})

test('approvals are visible for administrators, designated approvers and users with pending requests', () => {
  assert.equal(responseCount({ count: 3, results: [{}] }), 3)
  assert.equal(responseCount([{}, {}]), 2)
  assert.equal(responseCount(null), 0)
  assert.equal(shouldShowApprovals({ hasPerm: true, count: 0 }), true)
  assert.equal(shouldShowApprovals({ hasPerm: false, count: 2 }), true)
  assert.equal(shouldShowApprovals({ hasPerm: false, count: 0, isApprover: true }), true)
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

test('the personal workspace is listed first', () => {
  const sorted = sortWorkspaces([team('b', 'owner'), personal, team('a', 'viewer')])
  assert.deepEqual(
    sorted.map((item) => item.id),
    ['p', 'a', 'b']
  )
})

const UUID = '6f2b7c1e-0d4a-4e57-9a3b-2c1d0e9f8a7b'
const route = (path) => ({ path })

test('job console pages send the current workspace', () => {
  const page = route('/jobs/executions/e1')
  assert.equal(isJobConsolePath(page.path), true)
  assert.equal(workspaceHeaderForRoute(page, UUID), UUID)
  // The personal workspace sends no header.
  assert.equal(workspaceHeaderForRoute(page, 'personal'), '')
  assert.equal(workspaceHeaderForRoute(page, ''), '')
  // Anything else stored is ignored.
  assert.equal(workspaceHeaderForRoute(page, 'nope'), '')
  // Everywhere else: no workspace, so nothing runs in a team workspace by accident.
  for (const path of [
    '/workbench/assets/file-transfer',
    '/workbench/ops',
    '/jobsx',
    '/console/ops/workspaces',
    '/ops/task/logs/',
    '/settings/tasks'
  ]) {
    assert.equal(workspaceHeaderForRoute(route(path), UUID), null, path)
  }
  assert.equal(workspaceHeaderForRoute(undefined, UUID), null)

  const send = (r, ref) =>
    applyWorkspaceHeader({ url: '/api/v1/ops/job-templates/', headers: {} }, workspaceHeaderForRoute(r, ref))
      .headers[WORKSPACE_HEADER]
  assert.equal(send(page, UUID), UUID)
  assert.equal(send(page, 'personal'), undefined)
  assert.equal(send(route('/console/ops/workspaces'), UUID), undefined)
})

test('workspace refs come from links and storage', () => {
  assert.equal(normalizeWorkspaceRef(UUID), UUID)
  assert.equal(normalizeWorkspaceRef('personal'), 'personal')
  assert.equal(normalizeWorkspaceRef(''), 'personal')
  assert.equal(normalizeWorkspaceRef(null), 'personal')
  assert.equal(normalizeWorkspaceRef([UUID, 'x']), UUID)
  assert.equal(normalizeWorkspaceRef('nope'), null)
  assert.equal(normalizeWorkspaceRef('../x'), null)
  // Kept per user and organization.
  assert.equal(workspaceStorageKey('u1', 'o1'), 'opsWorkspace:u1:o1')
  assert.notEqual(workspaceStorageKey('u1', 'o1'), workspaceStorageKey('u1', 'o2'))
})

test('`?workspace=` selects a workspace and leaves the URL', () => {
  const linked = workspaceFromLocation({
    path: '/jobs/job-templates/j1',
    query: { workspace: UUID, oid: 'o1' },
    hash: '#x'
  })
  assert.deepEqual(linked, {
    ref: UUID,
    location: { path: '/jobs/job-templates/j1', query: { oid: 'o1' }, hash: '#x', replace: true }
  })
  assert.equal(workspaceFromLocation({ path: '/jobs/job-templates', query: { workspace: 'personal' } }).ref, 'personal')
  // An invalid value is dropped and selects nothing.
  const invalid = workspaceFromLocation({ path: '/jobs/job-templates', query: { workspace: 'x' } })
  assert.equal(invalid.ref, null)
  assert.deepEqual(invalid.location.query, {})
  assert.equal(workspaceFromLocation({ path: '/jobs/job-templates', query: {} }), null)
  assert.equal(workspaceFromLocation({ path: '/workbench/home', query: { workspace: UUID } }), null)
})

test('switching workspaces leaves the records of the previous one', () => {
  assert.equal(workspaceSwitchPath(`/jobs/job-templates/${UUID}`, UUID), '/jobs/job-templates')
  assert.equal(workspaceSwitchPath(`/jobs/job-templates/${UUID}/update`, UUID), '/jobs/job-templates')
  assert.equal(workspaceSwitchPath('/jobs/job-templates/create?type=playbook', UUID), '/jobs/job-templates')
  assert.equal(workspaceSwitchPath(`/jobs/scripts/${UUID}`, 'personal'), '/jobs/scripts')
  assert.equal(workspaceSwitchPath(`/jobs/projects/${UUID}/update`, UUID), '/jobs/projects')
  assert.equal(workspaceSwitchPath('/jobs/executions/12', UUID), '/jobs/executions')
  assert.equal(workspaceSwitchPath('/jobs/', UUID), '/jobs/job-templates')
  // Team-only pages fall back to the job list in the personal workspace.
  assert.equal(workspaceSwitchPath('/jobs/pool', 'personal'), '/jobs/job-templates')
  assert.equal(workspaceSwitchPath('/jobs/members', UUID), '/jobs/members')
  assert.equal(workspaceSwitchPath('/workbench/home', UUID), '/jobs/job-templates')
  assert.equal(workspaceSwitchPath(undefined, UUID), '/jobs/job-templates')
})

test('refs resolve in the workspace list', () => {
  const list = [team('a', 'viewer'), personal]
  assert.equal(resolveWorkspaceRef(list, 'a').id, 'a')
  assert.equal(resolveWorkspaceRef(list, 'personal').id, 'p')
  assert.equal(resolveWorkspaceRef(list, 'p').id, 'p')
  assert.equal(resolveWorkspaceRef(list, null).id, 'p')
  // Unknown ids (deleted, left, another organization) are unavailable, not personal.
  assert.equal(resolveWorkspaceRef(list, 'gone'), null)
  assert.equal(resolveWorkspaceRef([], 'personal').id, '')
  assert.equal(workspaceRef(team('a', 'viewer')), 'a')
  assert.equal(workspaceRef(personal), 'personal')
})

test('former job center pages map to the job console', () => {
  const go = (path, query = {}) => {
    const { path: target, query: targetQuery } = legacyJobCenterLocation({ path, query })
    return Object.keys(targetQuery).length
      ? `${target}?${new URLSearchParams(targetQuery)}`
      : target
  }
  assert.equal(go('/workbench/ops'), '/jobs/overview')
  assert.equal(go('/workbench/ops', { tab: 'library' }), '/jobs/library')
  assert.equal(go('/workbench/ops', { tab: 'workspaces' }), '/jobs/overview')
  assert.equal(go('/workbench/ops/job/create', { type: 'playbook' }), '/jobs/job-templates/create?type=playbook&workspace=personal')
  assert.equal(go('/workbench/ops/command/c1'), '/jobs/scripts/c1?workspace=personal')
  assert.equal(go('/workbench/ops/playbook/p1'), '/jobs/projects/p1?workspace=personal')
  assert.equal(go('/workbench/ops/executions/e1/', { oid: 'o1' }), '/jobs/executions/e1?oid=o1&workspace=personal')
  assert.equal(go(`/workbench/ops/w/${UUID}/pool`), `/jobs/pool?workspace=${UUID}`)
  assert.equal(go('/workbench/ops/w/personal/settings'), '/jobs/settings?workspace=personal')
  // Ids that are not workspaces open the personal one.
  assert.equal(go('/workbench/ops/w/nope/job'), '/jobs/job-templates?workspace=personal')
  assert.equal(go('/workbench/ops/adhoc'), '/jobs/quick-job?workspace=personal')
  assert.equal(go('/workbench/ops/approvals', { oid: 'o1' }), '/jobs/approvals?oid=o1')
  assert.equal(legacyJobCenterLocation({ path: '/workbench/ops/job', hash: '#x' }).hash, '#x')
})

test('administrators open team workspaces they did not join', () => {
  const list = [personal, team('a', 'viewer')]
  // Fetched by id with the administrator override in its actions.
  const fetched = team('b', null, { actions: ['view', 'run', 'edit', 'stop', 'manage'] })
  assert.equal(resolveCurrentWorkspace(list, 'a', fetched).id, 'a')
  assert.equal(resolveCurrentWorkspace(list, 'personal', fetched).id, 'p')
  assert.equal(resolveCurrentWorkspace(list, 'b', fetched), fetched)
  assert.equal(getWorkspacePerms(resolveCurrentWorkspace(list, 'b', fetched)).manage, true)
  // A workspace fetched earlier never stands in for another one.
  assert.equal(resolveCurrentWorkspace(list, 'c', fetched), null)
  assert.equal(resolveCurrentWorkspace(list, 'b', null), null)

  assert.deepEqual(workspaceLookupResult('b', fetched), {
    ref: 'b',
    status: 'found',
    workspace: fetched
  })
  // Another user's personal workspace, or a different object, is not opened.
  assert.equal(workspaceLookupResult('p2', { ...personal, id: 'p2' }).status, 'missing')
  assert.equal(workspaceLookupResult('b', team('x', 'owner')).status, 'missing')
  assert.equal(workspaceLookupResult('b', null).status, 'missing')

  // Only 404 and 403 mean unavailable; other failures can be retried.
  assert.equal(workspaceLookupStatus({ response: { status: 404 } }), 'missing')
  assert.equal(workspaceLookupStatus({ response: { status: 403 } }), 'missing')
  assert.equal(workspaceLookupStatus({ response: { status: 500 } }), 'error')
  assert.equal(workspaceLookupStatus(new Error('Network Error')), 'error')
})

test('quick runs come from the ops capabilities and settings from the ops section', () => {
  assert.equal(getWorkspacePerms(team('a', 'operator', { canQuickRun: true })).quickRun, true)
  assert.equal(getWorkspacePerms(team('a', 'owner', { canQuickRun: false })).quickRun, false)
  // The former top-level flag is gone.
  assert.equal(getWorkspacePerms({ ...team('a', 'owner'), capabilities: {}, can_quick_run: true }).quickRun, false)
  assert.equal(getWorkspacePerms(resolveWorkspaceRef([], 'personal')).quickRun, true)

  const workspace = { settings: { ops: { allow_operator_quick_run: true }, other: { x: 1 } } }
  assert.deepEqual(opsSettings(workspace), { allow_operator_quick_run: true })
  assert.deepEqual(opsSettings({ settings: {} }), {})
  assert.deepEqual(opsSettings(null), {})
  assert.deepEqual(opsSettingsPatch({ allow_operator_quick_run: false }), {
    ops: { allow_operator_quick_run: false }
  })
})

test('former console pages of team workspaces open in the job console', () => {
  const go = (path, query = {}) => {
    const location = legacyConsoleOpsLocation({ path, query })
    const search = new URLSearchParams(location.query).toString()
    return search ? `${location.path}?${search}` : location.path
  }
  assert.equal(go('/console/ops/workspaces'), '/jobs/workspaces?tab=team')
  assert.equal(go('/console/ops/workspaces/', { oid: 'o1' }), '/jobs/workspaces?oid=o1&tab=team')
  assert.equal(go('/console/ops/workspaces/w1'), '/jobs/team-workspaces/w1')
  assert.equal(go('/console/ops/workspaces/w1/update'), '/jobs/team-workspaces/w1/update')
  assert.equal(go('/console/ops/workspace-asset-requests'), '/jobs/approvals?tab=pending')
  assert.equal(go('/console/ops/workspace-asset-auto-approval-rules'), '/jobs/approvals?tab=rules')
  assert.equal(
    go('/console/ops/workspace-asset-auto-approval-rules/r1/update'),
    '/jobs/auto-approval-rules/r1/update'
  )
  assert.equal(go('/console/ops'), '/jobs/workspaces?tab=team')
})
