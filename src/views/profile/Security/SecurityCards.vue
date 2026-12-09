<template>
  <SettingsLoadState v-if="!initial" :failed="loadFailed" @retry="load" />
  <SettingsForm
    v-else
    ref="form"
    :url="url"
    :initial="initial"
    :fields="fields"
    :fields-meta="fieldsMeta"
    :numeric-fields="timeFields"
    :dividers="dividers"
    :need-get-object-detail="false"
    :remote-fields-meta="{}"
    :perform-submit="save"
    :after-save="refreshPolicy"
    @form-ready="revealLinkedCard"
  />
</template>

<script setup>
import { computed, h, onMounted, ref, shallowRef, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { useProfileCards } from '../profileCards'
import { ElMessage } from 'element-plus'
import { SettingsForm, createSettingsNumberField } from '@/components/Settings'
import SettingsLoadState from '@/components/Settings/SettingsLoadState.vue'
import { refreshWebSessionLock } from '@/composables/useWebSessionLock'
import request from '@/utils/request'
import UserPasswordSettings from './UserPasswordSettings.vue'

const { t } = useI18n()
const url = '/api/v1/users/profile/idle-lock/'
const sessionFields = [
  'web_idle_lock_time',
  'client_reauth_on_exit',
  'client_max_session_time',
  'client_idle_lock_time'
]
const timeFields = sessionFields.filter((name) => name.endsWith('_time'))
const dividers = [
  { field: 'web_idle_lock_time', title: 'PersonalSecurity.Web' },
  { field: 'client_reauth_on_exit', title: 'PersonalSecurity.Client' }
]
const form = ref(null)
const initial = shallowRef(null)
const preferences = shallowRef({})
const loadFailed = ref(false)
const restoring = ref(false)

const defaults = computed(() => ({
  web_idle_lock_time: preferences.value.web_idle_lock_limit,
  client_idle_lock_time: preferences.value.client_idle_lock_limit,
  client_max_session_time: preferences.value.client_max_session_limit,
  client_reauth_on_exit: preferences.value.client_reauth_on_exit_required
}))
const { card, revealLinkedCard } = useProfileCards(form, defaults)
const lockPasswordActionsId = 'lock-password-actions-' + useId()
const filePasswordActionsId = 'file-password-actions-' + useId()
const fields = [
  card(['Web', 'Client'], 'SecurityLoginSessionLayout.Title', sessionFields, { restore }),
  card('LockPassword', 'PersonalSecurity.LockPassword', ['lock_password'], {
    column: 2,
    wideColumn: 1,
    description: 'PersonalSecurity.LockDetails',
    descriptionSummary: 'PersonalSecurity.LockSummary',
    headerExtra: () => h('span', { id: lockPasswordActionsId })
  }),
  card('FileEncryption', 'PersonalSecurity.FileEncryption', ['file_encryption'], {
    descriptionSummary: 'PersonalSecurity.FileSummary',
    description: 'PersonalSecurity.FileDetails',
    headerExtra: () => h('span', { id: filePasswordActionsId })
  })
]
const passwordAction = (passwordType, clearButtonTarget) => ({
  component: UserPasswordSettings,
  label: '',
  persist: false,
  el: { passwordType, clearButtonTarget }
})
const fieldsMeta = {
  lock_password: passwordAction('lock', '#' + lockPasswordActionsId),
  file_encryption: passwordAction('file', '#' + filePasswordActionsId)
}

function timeField(name, label, details) {
  const limit = preferences.value[name.replace('_time', '_limit')]
  const min = limit ? 1 : 0
  const max = limit || 99999
  const unlimited = name === 'client_max_session_time'
  return {
    ...createSettingsNumberField(
      { min, max, unit: t('Minutes'), allowEmpty: true, placeholder: t('IdleLock.FollowAdmin') },
      t('SettingsForm.IntegerRange', { min, max })
    ),
    label: t('SecurityLoginSessionLayout.' + label),
    helpText: limit
      ? t('PersonalSecurity.TimeLimit', { minutes: limit })
      : t(unlimited ? 'PersonalSecurity.NoTimeLimit' : 'PersonalSecurity.NoLockLimit'),
    helpDetails: t('PersonalSecurity.' + details)
  }
}

function effectiveValues(data) {
  preferences.value = data
  return Object.fromEntries(sessionFields.map((name) => [name, data['effective_' + name]]))
}
async function load() {
  loadFailed.value = false
  try {
    const values = await request.get(url)
    const effective = effectiveValues(values)
    const required = values.client_reauth_on_exit_required
    fieldsMeta.web_idle_lock_time = timeField('web_idle_lock_time', 'IdleLock', 'WebIdleHelp')
    fieldsMeta.client_idle_lock_time = timeField('client_idle_lock_time', 'IdleLock', 'IdleHelp')
    fieldsMeta.client_max_session_time = timeField(
      'client_max_session_time',
      'ClientLifetime',
      'LifetimeHelp'
    )
    fieldsMeta.client_reauth_on_exit = {
      type: 'switch',
      attrs: { class: 'settings-row--switch' },
      label: t('SecurityLoginSessionLayout.ClientExit'),
      el: { disabled: required },
      helpText: t(required ? 'PersonalSecurity.ReauthRequired' : 'PersonalSecurity.ReauthHelp')
    }
    initial.value = effective
  } catch {
    loadFailed.value = true
  }
}
async function save(changes) {
  for (const name of timeFields) {
    if (Object.hasOwn(changes, name)) {
      const value = changes[name]
      changes[name] = value === '' || value == null ? null : Number(value)
    }
  }
  return effectiveValues(await request.patch(url, changes, { disableFlashErrorMsg: true }))
}
async function restore(names) {
  if (restoring.value) return
  restoring.value = true
  try {
    await form.value.waitForSavedField(names[0])
    await form.value?.saveFields(Object.fromEntries(names.map((name) => [name, null])))
  } catch {
    ElMessage.error(t('IdleLock.SaveFailed'))
  } finally {
    restoring.value = false
  }
}
function refreshPolicy() {
  void refreshWebSessionLock().catch(() => {})
}

onMounted(load)
</script>
