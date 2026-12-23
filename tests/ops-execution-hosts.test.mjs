import assert from 'node:assert/strict'
import test from 'node:test'
import {
  executionHostsUrl,
  failedHostCount,
  formatSeconds,
  hasHostResults,
  hostStatusValue,
  hostTotal,
  rerunState
} from '../src/utils/jms/executionHosts.js'

test('host list URLs filter by status, failed covering unreachable hosts', () => {
  assert.equal(executionHostsUrl('e1'), '/api/v1/ops/job-execution-hosts/?execution=e1')
  assert.equal(
    executionHostsUrl('e1', 'failed'),
    '/api/v1/ops/job-execution-hosts/?execution=e1&status=failed%2Cunreachable'
  )
  assert.equal(
    executionHostsUrl('e1', 'ok'),
    '/api/v1/ops/job-execution-hosts/?execution=e1&status=ok'
  )
  assert.equal(executionHostsUrl('e1', 'bogus'), '/api/v1/ops/job-execution-hosts/?execution=e1')
})

test('host counts', () => {
  const counts = { ok: 2, changed: 1, failed: 1, unreachable: 3, skipped: 0 }
  assert.equal(hostTotal(counts), 7)
  assert.equal(failedHostCount(counts), 4)
  assert.equal(hasHostResults({ host_counts: counts }), true)
  // Old executions and list rows have no per-host results.
  assert.equal(hasHostResults({ host_counts: null }), false)
  assert.equal(hasHostResults({ host_counts: { ok: 0 } }), false)
})

test('reruns follow what the backend allows', () => {
  assert.deepEqual(rerunState({ rerun: { all: true, failed: true, failed_hosts: 2 } }), {
    rerun: true,
    retryFailed: true,
    failed: 2,
    secrets: []
  })
  assert.deepEqual(rerunState({ rerun: { all: true, failed: false, failed_hosts: 0 } }), {
    rerun: true,
    retryFailed: false,
    failed: 0,
    secrets: []
  })
  assert.deepEqual(rerunState({}), { rerun: false, retryFailed: false, failed: 0, secrets: [] })
})

test('statuses and durations', () => {
  assert.equal(hostStatusValue({ status: { value: 'failed', label: 'Failed' } }), 'failed')
  assert.equal(hostStatusValue({ status: 'ok' }), 'ok')
  assert.equal(hostStatusValue(null), '')
  assert.equal(formatSeconds(0.2635), '0.26s')
  assert.equal(formatSeconds(20.157), '20.2s')
  assert.equal(formatSeconds(125), '2m 5s')
  assert.equal(formatSeconds(null), '-')
  assert.equal(formatSeconds(''), '-')
})
