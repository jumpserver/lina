import moment from 'moment'
import { getMomentLocale } from '@/i18n/moment'
import { safeDate } from '@/utils/common/time'
import { toSafeLocalDateStr } from '@/composables/useDateTime'

// Helpers for building the `heading` prop of GenericDetailPage:
// { icon: { src | name, round }, badges: [{ key, text, level, icon, tip }], meta: [{ key, text, title }] }

export function toTime(value) {
  if (!value) return 0
  const time = safeDate(value).getTime()
  return Number.isNaN(time) ? 0 : time
}

export function fromNow(vm, value) {
  const time = typeof value === 'number' ? value : toTime(value)
  if (!time) return ''
  return moment(time).locale(getMomentLocale(vm.$i18n.locale)).fromNow()
}

// Locale date without time, for ranges such as validity periods.
export function shortDate(vm, value) {
  const time = toTime(value)
  if (!time) return ''
  return moment(time).locale(getMomentLocale(vm.$i18n.locale)).format('L')
}

export function fullDate(value) {
  return toSafeLocalDateStr(value)
}

// x18n only finds keys passed to a bare `t(...)` in plain JS modules.
export function translator(vm) {
  return (key, values) => vm.$t(key, values)
}

export function lastLoginMeta(vm, value) {
  const t = translator(vm)
  const time = toTime(value)
  return {
    key: 'last_login',
    text: time
      ? t('DetailHeading.LastLogin', { time: fromNow(vm, time) })
      : t('DetailHeading.NeverLoggedIn'),
    title: time ? fullDate(value) : ''
  }
}

export function compactMeta(items) {
  return items.filter((item) => item && item.text)
}

const UNCHECKED = ['-', 'na', 'unknown', '', undefined, null]

// A successful session newer than the last check is fresher evidence than the check itself.
// Only successful sessions update date_last_login, so failed sessions never mark an asset or account down.
export function connectivityBadge(vm, object) {
  const t = translator(vm)
  const connectivity = object.connectivity || {}
  const lastLogin = toTime(object.date_last_login)
  const verified = toTime(object.date_verified)
  const unchecked = UNCHECKED.includes(connectivity.value)
  const checkText = unchecked
    ? t('AssetSummary.NotChecked')
    : `${connectivity.label}${verified ? ` (${fullDate(object.date_verified)})` : ''}`
  const tip = [
    `${t('AssetSummary.CheckResult')}: ${checkText}`,
    `${t('LastLoginTime')}: ${fullDate(object.date_last_login)}`,
    t('AssetSummary.ConnectivityTip')
  ]

  if (lastLogin && (!verified || lastLogin > verified)) {
    return {
      key: 'connectivity',
      level: 'ok',
      icon: 'fa-check-circle',
      text: `${t('AssetSummary.Reachable')} · ${t('AssetSummary.VerifiedBySession', {
        time: fromNow(vm, lastLogin)
      })}`,
      tip
    }
  }
  if (unchecked) {
    return {
      key: 'connectivity',
      level: 'muted',
      icon: 'fa-question-circle',
      text: t('AssetSummary.NotChecked'),
      tip
    }
  }
  const ok = connectivity.value === 'ok'
  const checkedAt = verified
    ? ` · ${t('AssetSummary.CheckedAt', { time: fromNow(vm, verified) })}`
    : ''
  return {
    key: 'connectivity',
    level: ok ? 'ok' : 'err',
    icon: ok ? 'fa-check-circle' : 'fa-times-circle',
    text: `${connectivity.label}${checkedAt}`,
    tip
  }
}

// Choices can have a numeric value (including 0). Only show the translated label.
export function choiceBadge(choice, levels = {}) {
  if (!choice?.label) return null
  return { key: 'status', text: choice.label, level: levels[choice.value] || 'muted' }
}

export function disabledBadge(vm, object) {
  const t = translator(vm)
  return object.is_active === false ? { key: 'disabled', text: t('Disabled') } : null
}

export function dateMeta(key, value, label) {
  if (!toTime(value)) return null
  const date = fullDate(value)
  return { key, text: label ? `${label}: ${date}` : date }
}

// Keep an execution or session identifiable without crowding out its timestamp.
export function recordIdMeta(id) {
  if (!id) return null
  const title = String(id)
  return { key: 'id', text: title.slice(0, 8), title }
}

export function recordHeading(items, badges = [], icon = null) {
  return { meta: compactMeta(items), badges: badges.filter(Boolean), icon }
}

export function scheduleMeta(vm, task) {
  const t = translator(vm)
  if (task.is_periodic == null) return null
  return {
    key: 'schedule',
    text: task.is_periodic
      ? task.periodic_display || task.crontab || t('Periodic')
      : t('ManualExecution')
  }
}
