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
      @form-ready="revealLinkedCard"
    />
  </Page>
</template>

<script setup>
import { onBeforeUnmount, ref, shallowRef, watchEffect } from 'vue'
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
let controller
let restoring = false

function afterSave({ lang }) {
  if (lang) pendingLanguage.value = lang
}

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

    const restore = async (fields) => {
      if (restoring) return
      restoring = true
      try {
        const current = form.value
        await current.waitForSavedField(fields[0])
        if (form.value === current) await restoreDefaults(current, fields)
      } catch {
        ElMessage.error(t('SetFailed'))
      } finally {
        restoring = false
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
load()
onBeforeUnmount(() => controller.abort())
</script>

<style scoped>
:deep(
  .settings-card
    .el-form-item:has(
      :is(.el-radio, .el-checkbox):not(.is-disabled):hover,
      :is(.el-radio__original, .el-checkbox__original):focus-visible
    )
    > .el-form-item__label
) {
  --settings-field-label-color: var(--el-color-primary);
}
</style>
