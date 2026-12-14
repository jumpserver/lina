import { computed, ref, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'
import { safeDate } from '@/utils/common/time'
import { toSafeLocalDateStr } from './useDateTime'

export const PASSWORD_EXPIRY_IN_CARD = Symbol('password-expiry-in-card')

const minute = 60_000
const hour = 60 * minute
const day = 24 * hour

export function usePasswordExpiry(getUser, noticeDays) {
  const store = useStore()
  const { t, locale } = useI18n()
  const lastUpdated = computed(() => {
    const value = getUser()?.date_password_last_updated
    const date = value && safeDate(value)
    return date && Number.isFinite(date.getTime()) ? date : null
  })
  const expiresAt = computed(() => {
    const days = store.getters.publicSettings.SECURITY_PASSWORD_EXPIRATION_TIME
    if (
      getUser()?.source?.value !== 'local' ||
      !lastUpdated.value ||
      !Number.isInteger(days) ||
      days < 1
    ) {
      return null
    }
    return lastUpdated.value.getTime() + days * day
  })

  // Use the actual expiry time, including the time of day, just as Core does.
  const now = ref(Date.now())
  const remaining = computed(() =>
    expiresAt.value === null ? Infinity : expiresAt.value - now.value
  )
  const expired = computed(() => remaining.value <= 0)
  const expiryNotice = computed(() => {
    const ms = remaining.value
    if (ms <= 0 || ms > noticeDays * day) return ''
    const [unit, size] = ms >= day ? ['day', day] : ms >= hour ? ['hour', hour] : ['minute', minute]
    const time = new Intl.RelativeTimeFormat(locale.value.replace('_', '-')).format(
      Math.ceil(ms / size),
      unit
    )
    return t('ProfileLoginPassword.ExpiresIn', {
      time,
      date: toSafeLocalDateStr(new Date(expiresAt.value))
    })
  })

  watchEffect((onCleanup) => {
    const ms = remaining.value
    if (!Number.isFinite(ms) || ms <= 0) return
    const delay =
      ms > noticeDays * day ? Math.min(day, ms - noticeDays * day) : Math.min(minute, ms)
    const timer = setTimeout(() => {
      now.value = Date.now()
    }, delay)
    onCleanup(() => clearTimeout(timer))
  })
  return { lastUpdated, expired, expiryNotice }
}
