import assert from 'node:assert/strict'
import test from 'node:test'
import {
  executionHostsUrl,
  executionStatus,
  failedHostCount,
  formatSeconds,
  hasHostResults,
  hostStatusRows,
  hostStatusValue,
  hostTotal,
  playStageRows,
  rerunState
} from '../src/utils/jms/executionHosts.js'

test('host summary links open the exact status, while retry covers both failure types', () => {
  assert.equal(executionHostsUrl('e1'), '/api/v1/ops/job-execution-hosts/?execution=e1')
  assert.equal(
    executionHostsUrl('e1', 'failed'),
    '/api/v1/ops/job-execution-hosts/?execution=e1&status=failed'
  )
  const counts = { failed: 1, unreachable: 3, skipped: 0 }
  const rows = hostStatusRows(counts, (key) => key)
  assert.deepEqual(
    rows.map((row) => [row.value, row.count]),
    [
      ['unreachable', 3],
      ['failed', 1]
    ]
  )
  assert.equal(failedHostCount(counts), 4)
  assert.equal(
    executionHostsUrl('e1', rows[0].value),
    '/api/v1/ops/job-execution-hosts/?execution=e1&status=unreachable'
  )
  assert.equal(
    executionHostsUrl('e1', 'ok'),
    '/api/v1/ops/job-execution-hosts/?execution=e1&status=ok'
  )
  assert.equal(executionHostsUrl('e1', 'bogus'), '/api/v1/ops/job-execution-hosts/?execution=e1')
})

test('play stages distinguish task counts, result counts and interrupted durations', () => {
  const t = (key, args) => (args ? [args.hosts, args.tasks] : key)
  const execution = {
    is_finished: false,
    summary: {
      stages: [
        { name: 'Deploy', hosts: 2, tasks: 1, start: 8, duration: 2, counts: { changed: 2 } },
        { name: 'Deploy', hosts: 1, tasks: 1, start: 10, duration: null, counts: {} }
      ]
    }
  }
  const [first, current] = playStageRows(execution, t, 14)
  assert.equal(first.elapsed, '2.00s')
  assert.deepEqual(first.summary, [2, 1])
  assert.equal(first.results[0].count, 2)
  assert.equal(current.elapsed, '4.00s')
  assert.equal(current.status, 'Running')
  execution.is_finished = true
  execution.date_finished = '1970-01-01T00:00:15Z'
  execution.summary.cancelled = true
  const stopped = playStageRows(execution, t, 99)[1]
  assert.equal(stopped.status, 'Cancelled')
  assert.equal(stopped.elapsed, '5.00s')
  assert.deepEqual(playStageRows({}, t), [])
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

test('execution status distinguishes waiting and running from failed results', () => {
  const status = (row) => executionStatus((key) => key, row)
  const waiting = { is_finished: false, is_success: false }
  assert.equal(status({}), null)
  assert.equal(status(waiting).text, 'Queued')
  assert.equal(status({ ...waiting, date_start: '2026-09-01' }).text, 'Running')
  assert.equal(status({ is_finished: true, is_success: true }).text, 'Success')
  assert.equal(status({ is_finished: true, is_success: false }).text, 'Failed')
  assert.equal(status({ is_finished: true }), null)
})

test('timed out hosts have an unknown outcome and are not failed-only retry targets', () => {
  const row = { is_finished: true, is_success: false, status: 'timeout' }
  assert.equal(executionStatus((key) => key, row).text, 'Timeout')
  assert.equal(executionStatus((key) => key, { ...row, status: { value: 'timeout' } }).text, 'Timeout')
  assert.equal(failedHostCount({ timeout: 2, failed: 1 }), 1)
  assert.equal(
    executionHostsUrl('e1', 'timeout'),
    '/api/v1/ops/job-execution-hosts/?execution=e1&status=timeout'
  )
})

test('excluded assets show partial success while intentional host limits do not', () => {
  const row = { is_finished: true, is_success: true }
  const status = (summary) => executionStatus((key) => key, { ...row, summary })
  assert.equal(status({ excludes: { beta: 'Not authorized' } }).text, 'Partial')
  assert.equal(status({ excludes: {}, limit_skipped: ['alpha'] }).text, 'Success')
})

test('a user cancellation is distinct from a failed command', () => {
  const row = { is_finished: true, is_success: false, summary: { cancelled: true } }
  assert.equal(executionStatus((key) => key, row).text, 'Cancelled')
})
