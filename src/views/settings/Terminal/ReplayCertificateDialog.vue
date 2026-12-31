<template>
  <SettingsDialog
    :visible="true"
    :title="action.title"
    :close-on-click-modal="false"
    :close-on-press-escape="!saving"
    :show-close="!saving"
    @update:visible="close"
  >
    <div class="certificate-action">
      <p>{{ hint }}</p>
      <SettingsCertificateInput
        v-if="action.name === 'import'"
        :value="candidate"
        :preview="preview"
        :max-bytes="16384"
        :label="t('ReplaySigning.Import')"
        :disabled="saving"
        required
        @input="candidate = $event"
      />
      <div v-else>
        <label class="settings-field-label" :for="id">{{ t('ReplaySigning.Organization') }}</label>
        <SettingsInput
          :id="id"
          :value="organization"
          :maxlength="64"
          :disabled="saving"
          required
          @input="organization = $event"
        />
      </div>
      <el-alert v-if="failed" type="error" :closable="false" :title="t('ReplaySigning.Failed')" />
    </div>
    <template #footer>
      <el-button :disabled="saving" @click="close">{{ t('Cancel') }}</el-button>
      <el-button type="primary" :loading="saving" :disabled="!valid" @click="submit">
        {{ action.title }}
      </el-button>
    </template>
  </SettingsDialog>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import { SettingsDialog, SettingsInput, SettingsCertificateInput } from '@/components/Settings'
import { validateCertificateBundle } from '@/components/Settings/certificateDer.js'
import { downloadText } from '@/utils/common/index'
import request from '@/utils/request'

const props = defineProps({
  action: { type: Object, required: true },
  current: { type: Object, required: true },
  url: { type: String, required: true }
})
const emit = defineEmits(['close', 'saved'])
const { t } = useI18n()
const id = useId()
const organization = ref(props.current.organization)
const candidate = ref({ content: '', filename: '', summary: null })
const saving = ref(false)
const failed = ref(false)
const hint = computed(
  () =>
    ({
      issue: t('ReplaySigning.ReissueHint'),
      csr: t('ReplaySigning.CSRHint'),
      import: t('ReplaySigning.ImportHint')
    })[props.action.name]
)
const valid = computed(() => {
  if (props.action.name === 'import') return !!candidate.value.summary?.certificates?.length
  const name = organization.value.trim()
  return !!name && Array.from(name).length <= 64
})
const options = { disableFlashErrorMsg: true }

async function preview(bundle, filename) {
  validateCertificateBundle(bundle)
  const data = await request.post(props.url, { action: 'preview', bundle }, options)
  return { ...data, filename }
}

let disposed = false
onBeforeUnmount(() => {
  disposed = true
})

function close() {
  if (!saving.value) emit('close')
}

async function submit() {
  if (saving.value || !valid.value) return
  saving.value = true
  failed.value = false
  const action = props.action.name
  const payload =
    action === 'import'
      ? { action, bundle: candidate.value.content }
      : { action, organization: organization.value.trim() }
  if (action !== 'csr') payload.fingerprint = props.current.fingerprint
  try {
    if (action === 'import') validateCertificateBundle(payload.bundle)
    const data = await request.post(props.url, payload, options)
    if (disposed) return
    if (action === 'csr') {
      downloadText(data.csr, 'replay-signing.csr')
    } else {
      emit('saved', data)
      ElMessage.success(t('UpdateSuccessMsg'))
    }
    emit('close')
  } catch {
    if (!disposed) failed.value = true
  } finally {
    if (!disposed) saving.value = false
  }
}
</script>

<style scoped>
.certificate-action {
  display: grid;
  gap: 16px;
}
p {
  margin: 0;
  color: var(--el-text-color-regular);
  line-height: 1.6;
}
label {
  display: block;
  margin-bottom: 8px;
}
</style>
