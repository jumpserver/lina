import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { test } from 'node:test'

import { getDayEnd, getRecentDateRange } from '../src/utils/common/time.js'

const timeModuleUrl = new URL('../src/utils/common/time.js', import.meta.url).href

test('getDayEnd stays on the same local calendar day without mutating input', () => {
  for (const hour of [0, 2, 8, 10, 23]) {
    const now = new Date(2026, 11, 3, hour, 30, 0, 0)
    const originalTime = now.getTime()
    const end = getDayEnd(now)

    assert.equal(now.getTime(), originalTime)
    assert.equal(end.getFullYear(), 2026)
    assert.equal(end.getMonth(), 11)
    assert.equal(end.getDate(), 3)
    assert.equal(end.getHours(), 23)
    assert.equal(end.getMinutes(), 59)
    assert.equal(end.getSeconds(), 59)
    assert.equal(end.getMilliseconds(), 999)
  }
})

test('recent range ends today, starts at local midnight, and handles cross-year and non-Date inputs', () => {
  const now = new Date(2026, 0, 3, 10, 45, 0, 0)
  const originalTime = now.getTime()
  const rangeFromDate = getRecentDateRange(7, now)
  const rangeFromTimestamp = getRecentDateRange(7, originalTime)
  const rangeFromString = getRecentDateRange(7, now.toISOString())

  assert.equal(now.getTime(), originalTime)
  assert.deepEqual(rangeFromTimestamp, rangeFromDate)
  assert.deepEqual(rangeFromString, rangeFromDate)

  const start = new Date(rangeFromDate.dateStart)
  const end = new Date(rangeFromDate.dateEnd)

  assert.equal(start.getFullYear(), 2025)
  assert.equal(start.getMonth(), 11)
  assert.equal(start.getDate(), 27)
  assert.equal(start.getHours(), 0)
  assert.equal(start.getMinutes(), 0)
  assert.equal(start.getSeconds(), 0)
  assert.equal(start.getMilliseconds(), 0)
  assert.equal(end.getFullYear(), 2026)
  assert.equal(end.getMonth(), 0)
  assert.equal(end.getDate(), 3)
  assert.equal(end.getHours(), 23)
  assert.equal(end.getMinutes(), 59)
  assert.equal(end.getSeconds(), 59)
  assert.equal(end.getMilliseconds(), 999)
})

test('recent range preserves Asia/Shanghai calendar days across UTC and DST boundaries', () => {
  const script = `
    import assert from 'node:assert/strict'
    import { getDayEnd, getRecentDateRange } from ${JSON.stringify(timeModuleUrl)}

    for (const hour of [0, 2, 8, 23]) {
      const now = new Date(2026, 11, 3, hour, 30, 0, 0)
      const end = getDayEnd(now)
      assert.equal(end.toISOString(), '2026-12-03T15:59:59.999Z')

      const range = getRecentDateRange(7, now)
      assert.equal(range.dateStart, '2026-11-25T16:00:00.000Z')
      assert.equal(range.dateEnd, '2026-12-03T15:59:59.999Z')
    }

    // Historical China Daylight Time transitions in Asia/Shanghai (1991-04-14 / 1991-09-15).
    const springNow = new Date(1991, 3, 15, 0, 30, 0, 0)
    const springStart = new Date(getRecentDateRange(7, springNow).dateStart)
    assert.equal(springStart.getFullYear(), 1991)
    assert.equal(springStart.getMonth(), 3)
    assert.equal(springStart.getDate(), 8)
    assert.equal(springStart.getHours(), 0)

    const fallNow = new Date(1991, 8, 16, 23, 30, 0, 0)
    const fallStart = new Date(getRecentDateRange(7, fallNow).dateStart)
    assert.equal(fallStart.getFullYear(), 1991)
    assert.equal(fallStart.getMonth(), 8)
    assert.equal(fallStart.getDate(), 9)
    assert.equal(fallStart.getHours(), 0)
  `

  execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    env: { ...process.env, TZ: 'Asia/Shanghai' },
    stdio: 'pipe'
  })
})
