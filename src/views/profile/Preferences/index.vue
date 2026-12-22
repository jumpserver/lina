<template>
  <Page :title="$t('Preferences')">
    <SettingsLoadState v-if="!config" :failed="failed" @retry="load" />
    <SettingsForm
      v-else
      ref="form"
      v-bind="config"
      :need-get-object-detail="false"
      :numeric-fields="['character_terminal_font_size']"
      :unordered-fields="['rdp_client_option']"
      :after-save="afterSave"
      @form-ready="onFormReady"
    />
  </Page>
</template>

<script setup>
import {
  nextTick,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  ref,
  shallowRef,
  watchEffect
} from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import { Page } from '@/layout/components'
import { SettingsForm, SettingsSelect } from '@/components/Settings'
import SettingsLoadState from '@/components/Settings/SettingsLoadState.vue'
import { createTerminalFields } from '@/components/Apps/WebTerminalSettings/fields'
import { useProfileCards } from '../profileCards'
import { applyLanguage, loadPreferences } from './preferences'

const { t } = useI18n()
const form = ref(null)
const defaults = shallowRef({})
const { card, revealLinkedCard } = useProfileCards(form, defaults)
const config = shallowRef(null)
const failed = ref(false)
const pendingLanguage = ref(null)
const refreshPending = ref(false)
const formReady = ref(false)
const restoring = ref(false)
let refreshTask
let commandFields = []
let channel
let active = true
let controller

function afterSave(changes) {
  if (changes.lang) pendingLanguage.value = changes.lang
  if (commandFields.some((name) => Object.hasOwn(changes, name))) {
    channel?.postMessage('changed')
  }
}

async function onFormReady() {
  revealLinkedCard()
  await nextTick()
  formReady.value = true
}

function requestRefresh() {
  if (active && !document.hidden) refreshPending.value = true
}

// A Luna edit can arrive during a save or an earlier refresh. Coalesce those
// notifications and read the user's effective values once the form is idle.
watchEffect(() => {
  if (!refreshPending.value || !formReady.value || restoring.value) return
  const current = form.value
  if (!current || current.isSubmitting || current.isRefreshing) return
  refreshPending.value = false
  refreshTask = current.refreshFields(commandFields, { preserveDrafts: true }).catch(() => {
    // Keep the current form and retry on the next focus or change.
  })
})

// Reload only once every edit is settled, including a failed save the user
// can still retry or revert on another card.
watchEffect(() => {
  const current = form.value
  if (!pendingLanguage.value || !current || current.isSubmitting) return
  if (current.hasUnsavedChanges({ includeAutomatic: true })) return
  applyLanguage(pendingLanguage.value)
  pendingLanguage.value = null
})

function preferenceFields(meta) {
  const fields = createTerminalFields(t, meta)
  const select = (name) => ({
    type: 'select',
    component: SettingsSelect,
    el: { options: meta[name]?.choices || [], clearable: false, filterable: false }
  })
  const language = select('lang')
  Object.assign(language.el, { name: 'preference-language', autocomplete: 'language' })
  fields.lang = {
    ...language,
    label: t('Language'),
    helpText: t('ProfilePreferences.LanguageHelp')
  }
  fields.rdp_keyboard_hook = {
    ...select('rdp_keyboard_hook'),
    label: t('ProfilePreferences.WindowsKeys'),
    helpText: t('ProfilePreferences.WindowsKeysHelp')
  }
  fields.printers_redirect = {
    type: 'switch',
    attrs: { class: 'settings-row--switch' },
    label: t('ProfilePreferences.Printers'),
    helpText: t('ProfilePreferences.PrintersHelp')
  }
  fields.rdp_client_option.el.description = t('ProfilePreferences.ClientOptionsHelp')
  return fields
}

async function load() {
  failed.value = false
  controller = new AbortController()
  const { signal } = controller
  try {
    const { sources, restoreDefaults, fieldDefaults, ...settings } = await loadPreferences(signal)
    if (signal.aborted) return
    defaults.value = fieldDefaults
    const names = Object.keys(sources)
    if (!names.length) throw new Error('Missing preference metadata')
    commandFields = names.filter((name) => sources[name].group === 'command_line')

    const restore = async (fields) => {
      if (restoring.value) return
      restoring.value = true
      try {
        const current = form.value
        await refreshTask
        await current.waitForSavedField(fields[0])
        if (form.value === current) await restoreDefaults(current, fields)
      } catch {
        ElMessage.error(t('SetFailed'))
      } finally {
        restoring.value = false
      }
    }
    const section = (tab, title, description, group, order) => {
      const available = names.filter((name) => {
        const general = name === 'lang' || name === 'file_name_conflict_resolution'
        return group ? !general && sources[name].group === group : general
      })
      const fields = [
        ...order.filter((name) => available.includes(name)),
        ...available.filter((name) => !order.includes(name))
      ]
      if (!fields.length) return null
      return card(tab, title, fields, { description, restore, compact: group === 'graphics' })
    }
    const fields = [
      section('Lina', 'WebTerminalSettings.General', 'ProfilePreferences.GeneralHelp', null, [
        'lang',
        'file_name_conflict_resolution'
      ]),
      section(
        'CommandLine',
        'WebTerminalSettings.CommandLine',
        'WebTerminalSettings.CommandLineHelp',
        'command_line',
        [
          'terminal_theme_name',
          'character_terminal_font_size',
          'is_backspace_as_ctrl_h',
          'is_right_click_quickly_paste'
        ]
      ),
      section(
        'Luna',
        'ProfilePreferences.Graphics',
        'ProfilePreferences.GraphicsHelp',
        'graphics',
        [
          'applet_connection_method',
          'rdp_resolution',
          'rdp_color_quality',
          'rdp_smart_size',
          'keyboard_layout',
          'rdp_keyboard_hook',
          'printers_redirect',
          'rdp_client_option'
        ]
      )
    ].filter(Boolean)
    config.value = {
      ...settings,
      fields,
      fieldsMeta: preferenceFields(settings.remoteFieldsMeta),
      dividers: [
        'is_backspace_as_ctrl_h',
        'rdp_resolution',
        'keyboard_layout',
        'printers_redirect'
      ].filter((name) => fields.some(([, items]) => items.indexOf(name) > 0))
    }
  } catch {
    if (signal.aborted) return
    controller.abort()
    failed.value = true
  }
}

try {
  channel = new BroadcastChannel('jumpserver:terminal-preferences')
  channel.onmessage = ({ data }) => {
    if (data === 'changed') requestRefresh()
  }
} catch {
  // Focus and route activation also work when BroadcastChannel is unavailable.
}
window.addEventListener('focus', requestRefresh)
onDeactivated(() => {
  active = false
  refreshPending.value = false
})
onActivated(() => {
  if (active) return
  active = true
  requestRefresh()
})
load()
onBeforeUnmount(() => {
  controller.abort()
  window.removeEventListener('focus', requestRefresh)
  channel?.close()
  channel = null
})
</script>
