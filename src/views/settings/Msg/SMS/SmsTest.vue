<template>
  <div class="sms-test">
    <PhoneInput
      structured-value
      searchable-code
      :value="value"
      :disabled="isDisabled"
      @input="updatePhone"
    />
    <el-button
      class="settings-manage-button"
      :disabled="isDisabled || pending || !provider"
      :loading="pending"
      :aria-label="$t('SMSSettings.SendTest')"
      @click="send"
    >
      <svg
        v-if="!pending"
        class="sms-test__send-icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M5 3h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9l-6 4V5a2 2 0 0 1 2-2Z M7 8h10 M7 12h6" />
      </svg>
      <span>{{ $t('SMSSettings.SendTest') }}</span>
    </el-button>
    <p v-if="error" class="sms-test__error" role="alert">{{ error }}</p>
  </div>
</template>

<script>
import isEqual from 'lodash/isEqual'
import PhoneInput from '@/components/Form/FormFields/PhoneInput.vue'
import { SETTINGS_EDITOR_CONTEXT } from '@/components/Settings/context'

export default {
  name: 'SmsTest',
  inheritAttrs: false,
  components: { PhoneInput },
  inject: { editor: { from: SETTINGS_EDITOR_CONTEXT } },
  props: {
    value: { type: [Object, String], default: null },
    disabled: Boolean,
    getProvider: { type: Function, required: true },
    buildPayload: { type: Function, required: true }
  },
  emits: ['input'],
  data() {
    return { error: '', pending: false, requestId: 0 }
  },
  computed: {
    isDisabled() {
      return this.disabled || !this.editor.canSubmit() || this.editor.isSubmitting()
    },
    backend() {
      return this.editor.getValues().SMS_BACKEND
    },
    provider() {
      return this.getProvider(this.backend)
    }
  },
  watch: {
    backend: 'clearRequest'
  },
  deactivated() {
    this.clearRequest()
  },
  beforeUnmount() {
    this.clearRequest()
  },
  methods: {
    updatePhone(phone) {
      this.error = ''
      this.$emit('input', phone)
    },
    clearRequest() {
      this.requestId++
      this.pending = false
      this.error = ''
    },
    snapshot(fields) {
      const values = this.editor.getValues()
      return Object.fromEntries(fields.map((field) => [field, values[field]]))
    },
    async send() {
      if (this.pending || this.isDisabled || !this.provider) return
      this.error = ''
      const backend = this.backend
      const { basic, template = [], secret } = this.provider
      const fields = [...basic, ...template, 'SMS_CODE_LENGTH', 'SMS_TEST_PHONE']
      const snapshot = this.snapshot(fields)
      if (!snapshot.SMS_TEST_PHONE?.phone?.trim()) {
        this.error = this.$t('SMSSettings.PhoneRequired')
        return
      }
      const requestId = ++this.requestId
      this.pending = true
      try {
        await this.editor.validateFields(fields)
      } catch {
        if (this.requestId === requestId) this.pending = false
        return
      }
      try {
        if (this.requestId !== requestId || this.backend !== backend || this.isDisabled) return
        if (!isEqual(snapshot, this.snapshot(fields))) {
          this.error = this.$t('SMSSettings.TestDraftChanged')
          return
        }
        const response = await this.$axios.post(
          `/api/v1/settings/sms/${backend}/testing/`,
          this.buildPayload(snapshot, secret),
          { disableFlashErrorMsg: true }
        )
        if (this.requestId === requestId) this.$message.success(response.msg || this.$t('Success'))
      } catch (error) {
        if (this.requestId === requestId) {
          const details = error.response?.data
          const messages = Object.entries(details || {})
            .filter(([field]) => ['detail', 'error', 'non_field_errors', ...fields].includes(field))
            .flatMap(([, message]) => message)
            .filter((message) => typeof message === 'string')
          this.error = messages.join(' · ') || this.$t('SMSSettings.TestFailed')
        }
      } finally {
        if (this.requestId === requestId) this.pending = false
      }
    }
  }
}
</script>

<style scoped>
.sms-test {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 10px;
  width: 100%;
  min-width: 0;
}
.sms-test > .phone-input {
  width: min(var(--settings-control-width), 100%);
  min-width: 0;
  border-radius: var(--list-corner-radius, 4px);
}
.sms-test > .el-button {
  margin: 0;
}
.sms-test__send-icon {
  width: 14px;
  height: 14px;
  flex: 0 0 14px;
  margin-inline-end: 6px;
}
.sms-test__error {
  flex-basis: 100%;
  margin: 0;
  font-size: 12px;
  color: var(--el-color-danger);
  overflow-wrap: anywhere;
}
</style>
