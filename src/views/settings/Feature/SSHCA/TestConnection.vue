<template>
  <el-button
    class="settings-reset-action"
    size="small"
    :loading="testing"
    :disabled="disabled || editor.isSubmitting() || !editor.canSubmit()"
    @click="test"
  >
    {{ t('TestConnection') }}
  </el-button>
</template>

<script setup>
import { inject, onBeforeUnmount, onDeactivated, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { SETTINGS_EDITOR_CONTEXT } from '@/components/Settings/context'
import request from '@/utils/request'
import { message } from '@/utils/vue/message'
import { certificateField, fieldNames, toPayload, usesCustomCA, verificationField } from './config'
import * as _ from 'lodash-es'

const props = defineProps({ disabled: Boolean })
const emit = defineEmits(['pending', 'result', 'sourceChange'])
const { t } = useI18n()
const editor = inject(SETTINGS_EDITOR_CONTEXT)
const testing = ref(false)
let version = 0

// The CA is tied to the endpoint and mount. The reactive editor also
// reports resets, which do not fire an individual input's change event.
watch(
  () => {
    const values = editor.getValues()
    return JSON.stringify([
      values.SSH_CA_OPENBAO_ADDR,
      values.SSH_CA_OPENBAO_MOUNT_POINT,
      values[verificationField],
      usesCustomCA(values) && values[certificateField]?.summary
    ])
  },
  () => emit('sourceChange')
)

function stop() {
  version++
  testing.value = false
  emit('pending', false)
}
onBeforeUnmount(stop)
onDeactivated(stop)

async function test() {
  if (props.disabled || testing.value || editor.isSubmitting() || !editor.canSubmit()) return
  const values = editor.getValues()
  if (!values.SSH_CA_OPENBAO_ADDR?.trim()) {
    editor.setFieldError('SSH_CA_OPENBAO_ADDR', t('FieldRequiredError'))
    return
  }
  const current = ++version
  const isCurrent = () => current === version && _.isEqual(values, editor.getValues())
  const fields = fieldNames.filter((key) => key !== certificateField || usesCustomCA(values))
  try {
    await editor.validateFields(fields)
  } catch {
    return
  }
  if (!isCurrent()) return
  testing.value = true
  emit('pending', true)
  try {
    const response = await request.post(
      '/api/v1/settings/ssh-ca/openbao/testing/',
      toPayload(values),
      {
        disableFlashErrorMsg: true
      }
    )
    if (!isCurrent()) return
    emit('result', { key: response.public_key, tested: true })
    message.success(response.msg || t('TestSuccessMsg'))
  } catch (error) {
    if (!isCurrent()) return
    const data = error.response?.data
    const invalid = fields.filter((key) => data?.[key])
    for (const key of invalid) editor.setFieldError(key, data[key])
    if (!invalid.length) {
      message.error(data?.msg || data?.detail || error.message || t('SSHCAForm.TestFailed'))
    }
  } finally {
    if (current === version) stop()
  }
}
</script>
