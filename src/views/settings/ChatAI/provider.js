import { computed, inject, provide, ref, shallowRef, watch } from 'vue'
import { SETTINGS_EDITOR_CONTEXT } from '@/components/Settings/context'
import { encryptPassword } from '@/utils/secure'

const CHAT_PROVIDER = Symbol('chat-provider')

export function provideChatProvider() {
  const models = shallowRef(null)
  const keyRevision = ref(0)
  provide(CHAT_PROVIDER, { models, keyRevision })
  return { models, onKeyCleared: () => keyRevision.value++ }
}

export function isValidURL(value, kind = 'model') {
  const address = String(value || '').trim()
  if (!address && kind === 'proxy') return true
  if (!/^https?:\/\/[\x21-\x7e]+$/i.test(address) || address.includes('\\')) return false
  // URL can normalize away path segments, empty credentials and query markers.
  if (kind !== 'iframe' && /[?#]|^https?:\/\/[^/]*@/i.test(address)) return false
  if (kind === 'proxy' && (!/^https?:\/\/[^/]+\/?$/i.test(address) || /:\/?$/.test(address))) {
    return false
  }
  try {
    const url = new URL(address)
    return Boolean(url.hostname) && url.port !== '0'
  } catch {
    return false
  }
}

export function modelAPIOptions(t) {
  return [
    { value: 'responses', label: t('ChatAIForm.Responses') },
    { value: 'chat_completions', label: t('ChatAIForm.ChatCompletions') }
  ]
}

export function useProvider() {
  const editor = inject(SETTINGS_EDITOR_CONTEXT)
  const { models, keyRevision } = inject(CHAT_PROVIDER)
  const form = computed(() => editor.getValues())
  const iframe = computed(() => form.value.CHAT_AI_METHOD === 'iframe')
  const endpointReady = computed(
    () => isValidURL(form.value.CHAT_AI_BASE_URL) && isValidURL(form.value.CHAT_AI_PROXY, 'proxy')
  )
  const modelReady = computed(() => !!form.value.CHAT_AI_MODEL?.trim())
  function onProviderChange(reset) {
    watch(
      [
        iframe,
        keyRevision,
        () => form.value.CHAT_AI_BASE_URL,
        () => form.value.CHAT_AI_API_TYPE,
        () => form.value.CHAT_AI_PROXY,
        () => form.value.CHAT_AI_IGNORE_VERIFY_CERTS
      ],
      reset
    )
    watch(
      () => form.value.CHAT_AI_API_KEY,
      (key, previous) => {
        // A successful save blanks the write-only field without changing the
        // provider that just returned the models or passed the connection test.
        if (previous && key === '' && editor.isSubmitting() && !editor.hasUnsavedChanges()) return
        reset()
      }
    )
  }
  return { editor, form, iframe, endpointReady, modelReady, models, onProviderChange }
}

// Discovery and testing use the current draft, independently of the form's PATCH.
export function providerPayload(form) {
  const payload = {
    CHAT_AI_BASE_URL: form.CHAT_AI_BASE_URL,
    CHAT_AI_API_TYPE: form.CHAT_AI_API_TYPE,
    CHAT_AI_PROXY: form.CHAT_AI_PROXY,
    CHAT_AI_IGNORE_VERIFY_CERTS: form.CHAT_AI_IGNORE_VERIFY_CERTS,
    CHAT_AI_MODEL: form.CHAT_AI_MODEL
  }
  if (form.CHAT_AI_API_KEY) payload.CHAT_AI_API_KEY = encryptPassword(form.CHAT_AI_API_KEY)
  return payload
}

export function reportError(editor, error, fallback) {
  const data = error?.response?.data
  const values = editor.getValues()
  let fieldError = false
  for (const [key, value] of Object.entries(data || {})) {
    if (!Object.hasOwn(values, key)) continue
    editor.setFieldError(key, Array.isArray(value) ? value.join(' ') : value)
    fieldError = true
  }
  if (!fieldError) return data?.detail || data?.msg || error?.message || fallback
}
