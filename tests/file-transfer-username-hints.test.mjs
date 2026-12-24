import assert from 'node:assert/strict'
import { test } from 'node:test'
import { accountHints, checkTargets, quickRequest } from '../src/views/ops/QuickRun/targets.js'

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
