<template>
  <el-button
    v-if="!iframe"
    class="settings-reset-action"
    size="small"
    :disabled="!editor.canSubmit() || editor.isSubmitting() || !endpointReady || !modelReady"
    :loading="testing"
    @click="test"
    >{{ t('TestConnection') }}</el-button
  >
</template>

<script setup>
import { onBeforeUnmount, onDeactivated, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { testChatAISettings } from '@/api/chatAiSettings'
import { message } from '@/utils/vue/message'
import { modelAPIOptions, providerPayload, reportError, useProvider } from './provider'

const { t } = useI18n()
const { editor, form, iframe, endpointReady, modelReady, onProviderChange } = useProvider()
const testing = ref(false)
let request = 0

function invalidate() {
  request++
  testing.value = false
}

onProviderChange(invalidate)
watch(() => form.value.CHAT_AI_MODEL, invalidate)
onBeforeUnmount(invalidate)
onDeactivated(invalidate)

async function test() {
  if (testing.value || iframe.value || !editor.canSubmit()) return
  const version = ++request
  try {
    await editor.validateFields(['CHAT_AI_BASE_URL', 'CHAT_AI_PROXY', 'CHAT_AI_MODEL'])
  } catch {
    return
  }
  if (version !== request) return
  testing.value = true
  try {
    const result = await testChatAISettings(providerPayload(form.value))
    if (version !== request) return
    const api = modelAPIOptions(t).find(({ value }) => value === result?.api_type)
    message.success(api ? `${t('ChatAITestPassed')} (${api.label})` : t('ChatAITestPassed'))
  } catch (error) {
    if (version !== request) return
    const detail = reportError(editor, error, t('ChatAIRequestFailed'))
    if (detail) message.error(detail)
  } finally {
    if (version === request) testing.value = false
  }
}
</script>
