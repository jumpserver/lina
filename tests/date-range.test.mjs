import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'

import { getCalendarDayRange, getDayEnd, getRecentDateRange } from '../src/utils/common/time.js'

const timeModuleUrl = new URL('../src/utils/common/time.js', import.meta.url).href
const pickerUrl = new URL(
  '../src/components/Form/FormFields/DatetimeRangePicker.vue',
  import.meta.url
)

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

test('getCalendarDayRange selects a single local calendar day for today and yesterday', () => {
  const now = new Date(2026, 0, 1, 10, 45, 0, 0)
  const originalTime = now.getTime()

  const [todayStart, todayEnd] = getCalendarDayRange(0, now)
  const [yesterdayStart, yesterdayEnd] = getCalendarDayRange(1, now)
  const [yesterdayFromTimestampStart, yesterdayFromTimestampEnd] = getCalendarDayRange(
    1,
    originalTime
  )

  assert.equal(now.getTime(), originalTime)
  assert.equal(yesterdayFromTimestampStart.getTime(), yesterdayStart.getTime())
  assert.equal(yesterdayFromTimestampEnd.getTime(), yesterdayEnd.getTime())

  assert.equal(todayStart.getFullYear(), 2026)
  assert.equal(todayStart.getMonth(), 0)
  assert.equal(todayStart.getDate(), 1)
  assert.equal(todayStart.getHours(), 0)
  assert.equal(todayStart.getMinutes(), 0)
  assert.equal(todayStart.getSeconds(), 0)
  assert.equal(todayStart.getMilliseconds(), 0)
  assert.equal(todayEnd.getFullYear(), 2026)
  assert.equal(todayEnd.getMonth(), 0)
  assert.equal(todayEnd.getDate(), 1)
  assert.equal(todayEnd.getHours(), 23)
  assert.equal(todayEnd.getMinutes(), 59)
  assert.equal(todayEnd.getSeconds(), 59)
  assert.equal(todayEnd.getMilliseconds(), 999)

  assert.equal(yesterdayStart.getFullYear(), 2025)
  assert.equal(yesterdayStart.getMonth(), 11)
  assert.equal(yesterdayStart.getDate(), 31)
  assert.equal(yesterdayStart.getHours(), 0)
  assert.equal(yesterdayStart.getMinutes(), 0)
  assert.equal(yesterdayStart.getSeconds(), 0)
  assert.equal(yesterdayStart.getMilliseconds(), 0)
  assert.equal(yesterdayEnd.getFullYear(), 2025)
  assert.equal(yesterdayEnd.getMonth(), 11)
  assert.equal(yesterdayEnd.getDate(), 31)
  assert.equal(yesterdayEnd.getHours(), 23)
  assert.equal(yesterdayEnd.getMinutes(), 59)
  assert.equal(yesterdayEnd.getSeconds(), 59)
  assert.equal(yesterdayEnd.getMilliseconds(), 999)
})

test('DatetimeRangePicker provides Today and Yesterday single-day shortcuts', async () => {
  const source = parse(await readFile(pickerUrl, 'utf8')).descriptor
  const component = new Function(
    'getCalendarDayRange',
    source.script.content.replace(/^import .*$/gm, '').replace('export default', 'return')
  )(getCalendarDayRange)

  const ctx = {
    dateStart: null,
    dateEnd: null,
    toMinMax: true,
    $route: { query: {} },
    $t: (key) => key,
    ...component.methods
  }
  const state = component.data.call(ctx)

  assert.deepEqual(
    state.shortcuts.map((shortcut) => shortcut.text),
    [
      'Today',
      'Yesterday',
      'DateLastWeek',
      'DateLastMonth',
      'DateLast3Months',
      'DateLastHarfYear',
      'DateLastYear'
    ]
  )

  const [todayStart, todayEnd] = state.shortcuts[0].value()
  assert.equal(todayStart.getFullYear(), todayEnd.getFullYear())
  assert.equal(todayStart.getMonth(), todayEnd.getMonth())
  assert.equal(todayStart.getDate(), todayEnd.getDate())
  assert.equal(todayStart.getHours(), 0)
  assert.equal(todayEnd.getHours(), 23)

  const [yesterdayStart, yesterdayEnd] = state.shortcuts[1].value()
  const expectedYesterday = new Date(todayStart)
  expectedYesterday.setDate(expectedYesterday.getDate() - 1)
  assert.equal(yesterdayStart.getFullYear(), expectedYesterday.getFullYear())
  assert.equal(yesterdayStart.getMonth(), expectedYesterday.getMonth())
  assert.equal(yesterdayStart.getDate(), expectedYesterday.getDate())
  assert.equal(yesterdayEnd.getFullYear(), expectedYesterday.getFullYear())
  assert.equal(yesterdayEnd.getMonth(), expectedYesterday.getMonth())
  assert.equal(yesterdayEnd.getDate(), expectedYesterday.getDate())
  assert.equal(yesterdayStart.getHours(), 0)
  assert.equal(yesterdayEnd.getHours(), 23)
  assert.equal(yesterdayEnd.getMinutes(), 59)
  assert.equal(yesterdayEnd.getSeconds(), 59)
  assert.equal(yesterdayEnd.getMilliseconds(), 999)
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
    import { getCalendarDayRange, getDayEnd, getRecentDateRange } from ${JSON.stringify(timeModuleUrl)}

    for (const hour of [0, 2, 8, 23]) {
      const now = new Date(2026, 11, 3, hour, 30, 0, 0)
      const end = getDayEnd(now)
      assert.equal(end.toISOString(), '2026-12-03T15:59:59.999Z')

      const [todayStart, todayEnd] = getCalendarDayRange(0, now)
      assert.equal(todayStart.toISOString(), '2026-12-02T16:00:00.000Z')
      assert.equal(todayEnd.toISOString(), '2026-12-03T15:59:59.999Z')

      const [yesterdayStart, yesterdayEnd] = getCalendarDayRange(1, now)
      assert.equal(yesterdayStart.toISOString(), '2026-12-01T16:00:00.000Z')
      assert.equal(yesterdayEnd.toISOString(), '2026-12-02T15:59:59.999Z')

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
