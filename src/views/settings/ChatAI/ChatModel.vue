<template>
  <div class="chat-model">
    <SettingsSelect
      :value="value"
      :options="options"
      :disabled="disabled"
      :fit-content="false"
      :placeholder="t('ChatAIModelPlaceholder')"
      :aria-label="t('ChatAIModel')"
      :aria-required="!!form.CHAT_AI_ENABLED"
      prefer-start
      filterable
      allow-create
      default-first-option
      fit-input-width
      @input="emit('input', $event.trim())"
    />
    <el-button
      link
      class="settings-field-action"
      :loading="loading"
      :disabled="disabled || editor.isSubmitting() || !endpointReady"
      @click="refresh()"
    >
      <el-icon v-if="!loading" :size="12" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round">
          <path
            d="M3 10a9 9 0 0 1 15.4-4.4L21 8m0-5v5h-5M21 14a9 9 0 0 1-15.4 4.4L3 16m0 5v-5h5"
            stroke-width="2.2"
          />
        </svg>
      </el-icon>
      <span class="settings-field-action__label">{{ t('ChatAIRefreshModels') }}</span>
    </el-button>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onDeactivated, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { discoverChatAIModels } from '@/api/chatAiSettings'
import { SettingsSelect } from '@/components/Settings'
import { message } from '@/utils/vue/message'
import { providerPayload, reportError, useProvider } from './provider'

defineOptions({ inheritAttrs: false })
const props = defineProps({ value: { type: String, default: '' }, disabled: Boolean })
const emit = defineEmits(['input'])
const { t } = useI18n()
const { editor, form, models, endpointReady, onProviderChange } = useProvider()
const loading = ref(false)
let request = 0

const options = computed(() => {
  const items = (models.value || []).map(({ id, label }) => ({ value: id, label: label || id }))
  if (props.value && !items.some((item) => item.value === props.value)) {
    items.unshift({ value: props.value, label: props.value })
  }
  return items
})

function invalidate() {
  request++
  loading.value = false
}

onProviderChange(() => {
  invalidate()
  models.value = null
})
// Populate options without making an untouched form dirty or sending unsaved credentials automatically.
watch(
  () => editor.getSavedValues().CHAT_AI_METHOD,
  (method) => {
    if (method === 'api') refresh(true)
  },
  { once: true }
)
onBeforeUnmount(invalidate)
onDeactivated(invalidate)

async function refresh(silent = false) {
  if (loading.value || !editor.canSubmit() || !endpointReady.value) return
  const version = ++request
  loading.value = true
  try {
    const values = silent ? editor.getSavedValues() : form.value
    const result = await discoverChatAIModels(providerPayload(values))
    if (version !== request) return
    models.value = Array.isArray(result?.models) ? result.models : []
    if (silent) return
    if (!models.value.length) return message.warning(t('ChatAINoModelsFound'))
    if (!props.value) emit('input', models.value[0].id)
  } catch (error) {
    if (version !== request || silent) return
    const detail = reportError(editor, error, t('ChatAIRequestFailed'))
    if (detail) message.error(detail)
  } finally {
    if (version === request) loading.value = false
  }
}
</script>

<style scoped>
.chat-model {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
  min-width: 0;
  width: 100%;
}
.chat-model > .settings-select {
  width: min(100%, var(--settings-control-width));
  min-width: 0;
}
</style>
