export function safeDate(s) {
  s = cleanDateStr(s)
  return new Date(s)
}

export function cleanDateStr(d) {
  for (let i = 0; i < 3; i++) {
    if (!isNaN(Date.parse(d))) {
      return d
    }
    if (!isNaN(Number(d)) || !d) {
      return d
    }
    switch (i) {
      case 0:
        d = d.split('/').join('-')
        break
      case 1:
        d = d.split('+')[0].trimRight()
        break
      case 2:
        d = d.replace(/-/g, '/')
    }
  }
  return d
}

export function getDaysAgo(days, now) {
  if (!now) {
    now = new Date()
  }
  return new Date(now.getTime() - 3600 * 1000 * 24 * days)
}

export function getDaysFuture(days, now) {
  if (!now) {
    now = new Date()
  }
  return new Date(now.getTime() + 3600 * 1000 * 24 * days)
}

export function getDayEnd(now) {
  const date = now != null ? new Date(now) : new Date()
  date.setHours(23, 59, 59, 999)
  return date
}

// Local calendar range for a single day `daysAgo` before `now` (0 = today, 1 = yesterday).
export function getCalendarDayRange(daysAgo = 0, now) {
  const base = now != null ? new Date(now) : new Date()
  const start = new Date(base)
  start.setDate(start.getDate() - daysAgo)
  start.setHours(0, 0, 0, 0)
  return [start, getDayEnd(start)]
}

// Local calendar range from `days` ago at 00:00:00.000 through today at 23:59:59.999.
export function getRecentDateRange(days, now) {
  const base = now != null ? new Date(now) : new Date()
  const start = new Date(base)
  start.setDate(start.getDate() - days)
  start.setHours(0, 0, 0, 0)
  return {
    dateStart: start.toISOString(),
    dateEnd: getDayEnd(base).toISOString()
  }
}

export function getDayFuture(days, now) {
  if (!now) {
    now = new Date()
  }
  return new Date(now.getTime() + 3600 * 1000 * 24 * days)
}

export function sleep(time) {
  return new Promise((resolve) => setTimeout(resolve, time))
}

export function formatDate(inputTime) {
  const date = new Date(inputTime)
  const y = date.getFullYear()
  let m = date.getMonth() + 1
  m = m < 10 ? '0' + m : m
  let d = date.getDate()
  d = d < 10 ? '0' + d : d
  let h = date.getHours()
  h = h < 10 ? '0' + h : h
  let minute = date.getMinutes()
  let second = date.getSeconds()
  minute = minute < 10 ? '0' + minute : minute
  second = second < 10 ? '0' + second : second
  // return y + '-' + m + '-' + d + ' ' + h + ':' + minute + ':' + second
  return y + '-' + m + '-' + d + 'T' + h + ':' + minute + ':' + second
}

// 将标准时间转换成时间戳
export function getDateTimeStamp(dateStr) {
  return Date.parse(dateStr.replace(/-/gi, '/'))
}
