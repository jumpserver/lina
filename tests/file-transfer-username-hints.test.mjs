import assert from 'node:assert/strict'
import { test } from 'node:test'
import { accountHints, checkTargets, confirmedTargets, inventoryTargets, quickRequest } from '../src/views/ops/QuickRun/targets.js'

const targets = { assets: ['a'], nodes: ['n'], inheritedIds: new Set(['a', 'b']) }

test('account hints retain targets and request upload authorization only in file mode', async () => {
  const axios = {
    post(url, body) {
      assert.equal(url, '/api/v1/ops/username-hints/')
      return body
    }
  }
  const expected = { assets: ['a'], nodes: ['n'], query: 'ops' }
  assert.deepEqual(await accountHints(axios, targets, 'ops', true), { ...expected, action: 'upload' })
  assert.deepEqual(await accountHints(axios, targets, 'ops', false), expected)
})

test('switching mode preserves account policy and sends the correct permission check', () => {
  const account = { assets: ['a'], nodes: ['n'], runas: 'ops', runas_policy: 'privileged_first' }
  const form = upload => quickRequest(targets, 'ops', 'privileged_first', 'python', upload)
  assert.deepEqual(form(true), { ...account, module: 'shell', type: 'upload_file' })
  assert.deepEqual(form(false), { ...account, module: 'python' })
})

test('checks never reuse command authorization for upload and exclude rejected hosts', async () => {
  const axios = {
    post(url, body) {
      assert.equal(url, '/api/v1/ops/classified-hosts/')
      return body.type === 'upload_file'
        ? { runnable: [{ id: 'a' }], error: [{ id: 'b', error: 'Denied' }] }
        : { runnable: [{ id: 'a' }, { id: 'b' }], error: [] }
    }
  }
  const check = upload => checkTargets(axios, quickRequest(targets, 'ops', 'skip', 'shell', upload), targets.inheritedIds)
  assert.deepEqual((await check(false)).assets, ['a', 'b'])
  const upload = await check(true)
  assert.deepEqual(upload.assets, ['a'])
  assert.equal(upload.classified.error[0].id, 'b')
  assert.equal(upload.changes, null)
})

test('new members of selected nodes require confirmation even with the same asset count', async () => {
  const axios = { post: async () => ({ runnable: [{ id: 'a' }, { id: 'new' }], error: [] }) }
  const result = await checkTargets(axios, targets, targets.inheritedIds)
  assert.deepEqual(result.assets, ['a'])
  assert.deepEqual(result.changes, { added: 1, removed: 1 })
})

test('published inventory checks use the operation and freeze only reviewed usernames', async () => {
  const runnable = [
    { id: 'web', account: 'deploy' },
    { id: 'db', account: 'ops' },
    { id: 'cache', account: 'deploy' }
  ]
  const selection = inventoryTargets('prod', { runnable })
  for (const upload of [false, true]) {
    const request = quickRequest(selection, 'ignored', 'privileged_first', 'python', upload)
    const axios = {
      async get(url, { params }) {
        assert.equal(url, '/api/v1/ops/inventories/prod/quick-targets/')
        assert.deepEqual(params, upload
          ? { action: 'upload', module: 'shell' }
          : { action: 'execute', module: 'python' })
        return { runnable, error: [] }
      }
    }
    const result = await checkTargets(axios, request)
    assert.equal(result.changes, null)
    assert.deepEqual(result.assets, ['web', 'db', 'cache'])
    const body = confirmedTargets(request, ['web', 'cache'], result.classified)
    assert.deepEqual(body, {
      assets: ['web', 'cache'], nodes: [], module: upload ? 'shell' : 'python',
      ...(upload ? { type: 'upload_file' } : {}),
      account_mode: 'custom', runas_policy: 'skip',
      account_overrides: [{ kind: 'assets', ids: ['web', 'cache'], account: 'deploy' }]
    })
    assert.equal(confirmedTargets(request, result.assets, result.classified).account_overrides.length, 2)
  }
})

test('inventory changes require opt-in and a retry cannot expand the selected subset', async () => {
  const selection = inventoryTargets('prod', {
    runnable: [{ id: 'a', account: 'ops' }, { id: 'b', account: 'ops' }, { id: 'c', account: 'ops' }]
  })
  const request = quickRequest(selection, '', 'skip', 'shell', false)
  const axios = { get: async () => ({
    runnable: [{ id: 'a', account: 'ops' }, { id: 'b', account: 'root' }, { id: 'd', account: 'ops' }],
    error: [{ id: 'e', error: 'denied' }]
  }) }
  const result = await checkTargets(axios, request)
  assert.deepEqual(result.assets, ['a'])
  assert.deepEqual(result.changes, { added: 1, removed: 1, changed: 1 })
  const retry = await checkTargets(axios, { ...request, retry: true, assets: ['a'] })
  assert.deepEqual(retry.classified, { runnable: [{ id: 'a', account: 'ops' }], error: [] })
  assert.equal(retry.changes, null)
})

test('explicit inventory selections constrain command and upload rechecks, including account changes', async () => {
  const web = { id: 'web', account: 'deploy' }
  const db = { id: 'db', account: 'ops', required: true }
  const cache = { id: 'cache', account: 'ops' }
  const selection = inventoryTargets('prod', { runnable: [web, db, cache] }, new Set(['web']))
  assert.deepEqual(selection.assets, ['web', 'db'])
  assert.deepEqual([...selection.accounts], [['web', 'deploy'], ['db', 'ops']])
  for (const upload of [false, true]) {
    const request = quickRequest(selection, '', 'skip', 'python', upload)
    const get = async () => ({
      runnable: [web, db, cache, { id: 'new', account: 'ops' }],
      error: [{ id: 'excluded', error: 'denied' }]
    })
    const checked = await checkTargets({ get }, request)
    assert.equal(checked.changes, null)
    assert.deepEqual(checked.classified, { runnable: [web, db], error: [] })
    const body = confirmedTargets(request, checked.assets, checked.classified)
    assert.deepEqual(body.assets, ['web', 'db'])
    assert.equal('inventorySubset' in body, false)
    assert.deepEqual(body.account_overrides, [
      { kind: 'assets', ids: ['web'], account: 'deploy' },
      { kind: 'assets', ids: ['db'], account: 'ops', required: true }
    ])
    const changed = await checkTargets({ get: async () => ({
      runnable: [{ ...web, account: 'root' }, db, cache], error: []
    }) }, request)
    assert.deepEqual(changed.assets, ['db'])
    assert.deepEqual(changed.changes, { added: 0, removed: 0, changed: 1 })
    assert.deepEqual(changed.classified.runnable.map(host => host.id), ['web', 'db'])
    const blocked = await checkTargets({ get: async () => ({
      runnable: [web, db, { ...cache, required: true }], error: []
    }) }, request)
    assert.equal(blocked.requiresReselection, true)
    assert.deepEqual(blocked.assets, [])
  }
})

test('direct execution keeps the account policy and freezes expanded nodes', () => {
  const request = quickRequest(targets, 'ops', 'privileged_only', 'shell', false)
  assert.deepEqual(confirmedTargets(request, ['a', 'b']), {
    assets: ['a', 'b'], nodes: [], module: 'shell', runas: 'ops', runas_policy: 'privileged_only'
  })
})


test('quick inventory selection blocks unavailable dependencies and keeps required flags per asset', () => {
  const runnable = [{id:'db', account:'ops',required:true},{id:'web',account:'ops'}]
  assert.deepEqual(inventoryTargets('prod',{runnable,required_error:'blocked'}).assets, [])
  const selected = inventoryTargets('prod',{runnable})
  const request = quickRequest(selected,'','skip','shell',false)
  assert.deepEqual(confirmedTargets(request,selected.assets,{runnable}).account_overrides,[
    {kind:'assets',ids:['db'],account:'ops',required:true},
    {kind:'assets',ids:['web'],account:'ops'}
  ])
})

test('retry cannot skip a newly required asset or run on it without review', async () => {
  const request = quickRequest(inventoryTargets('prod', { runnable: [{ id: 'web', account: 'ops' }] }), '', 'skip', 'shell', false)
  const axios = { get: async () => ({
    runnable: [{ id: 'web', account: 'ops' }, { id: 'db', account: 'ops', required: true }],
    error: []
  }) }
  const result = await checkTargets(axios, { ...request, retry: true })
  assert.equal(result.requiresReselection, true)
  assert.deepEqual(result.assets, [])
})

test('quick runs preflight each assigned account and submit only the reviewed subset', async () => {
  const accounts = new Map([['web', 'deploy'], ['db', 'ops']])
  const selected = { assets: [...accounts.keys()], accounts, nodes: [] }
  for (const upload of [false, true]) {
    const request = quickRequest(selected, '', 'skip', 'python', upload)
    const axios = { post: async (url, body) => {
      assert.equal(url, '/api/v1/ops/quick-targets/')
      assert.equal(body.action, upload ? 'upload' : 'execute')
      assert.equal(body.module, upload ? 'shell' : 'python')
      assert.deepEqual(body.targets, [{ id: 'web', account: 'deploy' }, { id: 'db', account: 'ops' }])
      return { runnable: [body.targets[0]], error: [{ id: 'db' }] }
    } }
    const result = await checkTargets(axios, request)
    assert.deepEqual(result.assets, ['web'])
    const payload = confirmedTargets(request, result.assets, result.classified)
    assert.equal(payload.account_mode, 'custom')
    assert.equal(payload.runas_policy, 'skip')
    assert.deepEqual(payload.account_overrides, [{ kind: 'assets', ids: ['web'], account: 'deploy' }])
  }
})
