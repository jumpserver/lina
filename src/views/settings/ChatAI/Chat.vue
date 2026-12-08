<template>
  <SettingsLoadState v-if="!initial" :failed="failed" @retry="load" />
  <SettingsFormPanel
    v-else
    class="chat-ai-settings"
    alignment="start"
    constrain-surface
    :max-width="1000"
  >
    <SettingsForm
      ref="settingsForm"
      :url="CHAT_SETTINGS_URL"
      :initial="initial"
      :need-get-object-detail="false"
      :remote-fields-meta="{}"
      :fields="fields"
      :fields-meta="fieldsMeta"
      :can-submit="$hasPerm('settings.change_chatai')"
      :encrypted-fields="['CHAT_AI_API_KEY']"
      :has-detail-in-msg="false"
      :perform-submit="save"
      :after-save="syncPublicSettings"
      update-success-msg="ChatAISettingsSaved"
      save-mode="manual"
      submit-visible-fields-only
    >
      <template #form-actions>
        <ChatTest />
      </template>
    </SettingsForm>
  </SettingsFormPanel>
</template>

<script setup>
import { h, markRaw, ref, shallowRef, useId } from 'vue'
import { ElTag } from 'element-plus'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'
import { CHAT_SETTINGS_URL, getChatAISettings, saveChatAISettings } from '@/api/chatAiSettings'
import {
  SettingsForm,
  SettingsFormPanel,
  SettingsInput,
  SettingsPasswordInput,
  SettingsRadioGroup
} from '@/components/Settings'
import SettingsLoadState from '@/components/Settings/SettingsLoadState.vue'
import { createSettingsSecrets } from '@/components/Settings/secrets'
import ChatModel from './ChatModel.vue'
import ChatTest from './ChatTest.vue'
import { isValidURL, provideChatProvider } from './provider'

const { t } = useI18n()
const { models, onKeyCleared } = provideChatProvider()
const secrets = createSettingsSecrets('chat', t, onKeyCleared)
const store = useStore()
const settingsForm = ref(null)
const enableCheckboxId = useId()
const initial = shallowRef(null)
const failed = ref(false)
let legacyEmbed = false

const formSections = [
  {
    id: 'basic',
    title: 'Basic',
    fields: ['CHAT_AI_ENABLED', 'CHAT_AI_METHOD']
  },
  {
    id: 'iframe',
    title: 'ChatAIIframeMethod',
    fields: ['CHAT_AI_EMBED_URL']
  },
  {
    id: 'provider',
    title: 'ChatAIConnectionSection',
    fields: ['CHAT_AI_BASE_URL', 'CHAT_AI_API_KEY', 'CHAT_AI_PROXY', 'CHAT_AI_MODEL']
  }
]
const fields = [
  [
    '',
    formSections.flatMap((section) => section.fields),
    { subgroup: true, compact: true, formCard: true, formSections }
  ]
]
const methods = [
  { value: 'api', label: t('ChatAIBuiltInMethod') },
  { value: 'iframe', label: t('ChatAIIframeMethod') }
]
const iframe = (form) => form.CHAT_AI_METHOD === 'iframe'
const address = (key) => ({
  type: 'input',
  component: SettingsInput,
  attrs: { class: 'settings-row--bounded' },
  label: t(key),
  labelIcon: 'Link',
  required: (form) => form.CHAT_AI_ENABLED,
  el: {
    type: 'url',
    inlineEdit: true,
    autocomplete: 'off',
    spellcheck: false,
    placeholder: t(key + 'Placeholder')
  },
  helpText: t(key + 'Hint'),
  rules: [
    {
      trigger: 'blur',
      validator: (rule, value, done) => {
        const enabled = settingsForm.value?.getValues().CHAT_AI_ENABLED
        // An unchanged legacy endpoint must not prevent disabling the assistant.
        if (!enabled && value === initial.value?.[rule.field]) return done()
        if (!value?.trim()) return done(enabled ? new Error(t('FieldRequiredError')) : undefined)
        done(isValidURL(value) ? undefined : new Error(t(key + 'Invalid')))
      }
    }
  ]
})
const fieldsMeta = {
  CHAT_AI_ENABLED: {
    type: 'checkbox',
    attrs: { class: 'settings-row--inline-checkbox', for: enableCheckboxId },
    el: { id: enableCheckboxId },
    label: t('ChatAIForm.Enable'),
    helpText: ''
  },
  CHAT_AI_METHOD: {
    type: 'radio-group',
    component: SettingsRadioGroup,
    label: t('ChatAIMethod'),
    options: methods,
    el: { inline: true, options: methods },
    helpText: (value) =>
      t(value === 'iframe' ? 'ChatAIIframeConnectionDescription' : 'ChatAIForm.APIHelp'),
    helpDetails: (value) => t(value === 'iframe' ? 'ChatAIIframeSecurity' : 'ChatAICapabilityHint')
  },
  CHAT_AI_EMBED_URL: {
    ...address('ChatAIIframeURL'),
    hidden: (form) => !iframe(form)
  },
  CHAT_AI_BASE_URL: {
    ...address('ChatAIBaseURL'),
    hidden: iframe
  },
  CHAT_AI_API_KEY: {
    component: SettingsPasswordInput,
    attrs: { class: 'settings-row--bounded' },
    label: t('ChatAIAPIKey'),
    trim: false,
    hidden: iframe,
    el: {
      ...secrets.props('CHAT_AI_API_KEY', t('ChatAIAPIKey')),
      placeholder: t('ChatAIAPIKeyPlaceholder')
    },
    helpText: t('ChatAIForm.KeyHelp'),
    helpDetails: t('ChatAIForm.KeyDetails')
  },
  CHAT_AI_PROXY: {
    type: 'input',
    component: SettingsInput,
    attrs: { class: 'settings-row--bounded' },
    label: t('ChatAIProxy'),
    hidden: iframe,
    el: {
      type: 'text',
      inlineEdit: true,
      autocomplete: 'off',
      spellcheck: false,
      placeholder: t('ChatAIProxyPlaceholder')
    },
    helpText: t('ChatAIProxyHint')
  },
  CHAT_AI_MODEL: {
    component: ChatModel,
    attrs: { class: 'settings-row--bounded' },
    label: t('ChatAIModel'),
    hidden: iframe,
    required: (form) => form.CHAT_AI_ENABLED && !iframe(form),
    rules: [
      {
        trigger: 'change',
        validator: (_rule, value, done) => {
          const required = settingsForm.value?.getValues().CHAT_AI_ENABLED
          done(required && !value?.trim() ? new Error(t('ChatAIModelRequired')) : undefined)
        }
      },
      { max: 256, trigger: 'change', message: t('SettingsForm.MaxLength', { max: 256 }) }
    ],
    helpText: t('ChatAIForm.ModelHelp'),
    helpTextFormatter: () =>
      models.value &&
      h(
        ElTag,
        { class: 'chat-model__count', size: 'small', role: 'status', disableTransitions: true },
        () => t('ChatAIModelsLoaded', { count: models.value.length })
      )
  }
}
for (const meta of Object.values(fieldsMeta)) {
  if (meta.component) markRaw(meta.component)
  meta.atChange = (id) => {
    if (id === 'CHAT_AI_ENABLED') {
      settingsForm.value?.clearFieldErrors([
        id,
        'CHAT_AI_BASE_URL',
        'CHAT_AI_EMBED_URL',
        'CHAT_AI_MODEL'
      ])
      return
    }
    // Provider changes can invalidate (or resolve) a saved-key destination error.
    const fields = ['CHAT_AI_BASE_URL', 'CHAT_AI_PROXY'].includes(id)
      ? [id, 'CHAT_AI_API_KEY']
      : [id]
    settingsForm.value?.clearFieldErrors(fields)
  }
  meta.preserveLabelCase = true
  meta.helpTextAsTip = false
  meta.helpTextAsPlaceholder = false
}

async function load() {
  failed.value = false
  try {
    const config = secrets.read(await getChatAISettings(), ['CHAT_AI_API_KEY'])
    const method = config.CHAT_AI_METHOD?.value ?? config.CHAT_AI_METHOD
    legacyEmbed = method === 'embed'
    initial.value = {
      CHAT_AI_ENABLED: !!config.CHAT_AI_ENABLED,
      CHAT_AI_METHOD: ['embed', 'iframe'].includes(method) ? 'iframe' : 'api',
      CHAT_AI_EMBED_URL: config.CHAT_AI_EMBED_URL || '',
      CHAT_AI_BASE_URL: config.CHAT_AI_BASE_URL || '',
      CHAT_AI_API_KEY: '',
      CHAT_AI_PROXY: config.CHAT_AI_PROXY || '',
      CHAT_AI_MODEL: config.CHAT_AI_MODEL || ''
    }
  } catch {
    failed.value = true
  }
}

async function save(changes) {
  // Legacy installations used "embed". Include the canonical method even
  // when only the URL changes, so the server validates the iframe endpoint.
  const payload =
    legacyEmbed && changes.CHAT_AI_ENABLED !== false
      ? { CHAT_AI_METHOD: 'iframe', ...changes }
      : changes
  const result = await saveChatAISettings(payload)
  if (payload.CHAT_AI_METHOD) legacyEmbed = false
  // The key is write-only. Never retain its submitted value as the reset baseline.
  return secrets.read(result, ['CHAT_AI_API_KEY'])
}

function syncPublicSettings(saved, changes) {
  const settings = { ...store.getters.publicSettings }
  const publicFields = ['CHAT_AI_ENABLED', 'CHAT_AI_METHOD', 'CHAT_AI_EMBED_URL']
  for (const key of publicFields) {
    if (Object.hasOwn(changes, key)) settings[key] = saved[key]?.value ?? saved[key] ?? changes[key]
  }
  return store.dispatch('settings/changeSetting', { key: 'publicSettings', value: settings })
}

load()
</script>

<style scoped>
:deep([data-setting-field='CHAT_AI_MODEL'] .help-block:empty) {
  display: none;
}
</style>
