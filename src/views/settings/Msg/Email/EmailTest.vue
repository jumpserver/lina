<template>
  <div class="email-test__control">
    <SettingsInput
      ref="recipient"
      class="email-test-input"
      :value="value"
      :disabled="isDisabled"
      :aria-label="$t('EmailSettings.Recipient')"
      :maxlength="128"
      :invalid="!!error"
      inline-edit
      autocomplete="off"
      type="email"
      @input="updateRecipient"
    />
    <el-button
      class="settings-manage-button"
      :disabled="isDisabled || submitting"
      :loading="pending"
      :aria-label="$t('EmailSettings.SendTest')"
      @click="sendTest"
    >
      <svg
        v-if="!pending"
        class="email-test__send-icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="m21 3-7 18-4-7-7-4 18-7Z M10 14 21 3" />
      </svg>
      <span>{{ $t('EmailSettings.SendTest') }}</span>
    </el-button>
  </div>
  <p class="help-block email-test__help">
    {{ $t('EmailSettings.RecipientHelp') }}
  </p>
  <p v-if="showLocalError" class="el-form-item__error email-test__error" role="alert">
    {{ error }}
  </p>
</template>

<script>
import isEqual from 'lodash/isEqual'
import { useFormItem } from 'element-plus'
import { SettingsInput } from '@/components/Settings'
import { SETTINGS_EDITOR_CONTEXT } from '@/components/Settings/context'
import { testEmailSetting } from '@/api/settings'
import { encryptPassword } from '@/utils/secure'
import {
  emailTestSnapshot,
  toEmailTestPayload,
  emailTestErrorMessage,
  isEmailCertificateRequired,
  isValidEmailCertificate
} from './config'

export default {
  name: 'EmailTest',
  inheritAttrs: false,
  components: { SettingsInput },
  inject: { settingsEditorContext: { from: SETTINGS_EDITOR_CONTEXT, default: null } },
  props: { value: { type: String, default: '' }, disabled: Boolean },
  emits: ['input'],
  setup() {
    return { formItemContext: useFormItem().formItem }
  },
  data() {
    return { pending: false, error: '', requestVersion: 0 }
  },
  computed: {
    showLocalError() {
      // Form validation owns invalid-address errors; don't repeat them when the
      // same draft is also checked by Send. Keep request errors local otherwise.
      return !!this.error && this.formItemContext?.validateState !== 'error'
    },
    isDisabled() {
      return this.disabled || this.settingsEditorContext?.canSubmit() === false
    },
    submitting() {
      return (
        !!this.settingsEditorContext?.isSubmitting() &&
        !this.settingsEditorContext?.isAutoSaving?.()
      )
    }
  },
  watch: {
    value() {
      this.error = ''
    }
  },
  deactivated() {
    this.requestVersion++
    this.pending = false
  },
  beforeUnmount() {
    this.requestVersion++
  },
  methods: {
    updateRecipient(value) {
      this.error = ''
      this.$emit('input', value)
    },
    async sendTest() {
      if (this.isDisabled || this.submitting || this.pending) return
      this.error = ''
      const recipient = this.value.trim()
      if (!recipient || this.$refs.recipient.$el.querySelector('input').validity.typeMismatch) {
        this.error = this.$t('InputEmailAddress')
        return
      }
      if (Array.from(recipient).length > 128) {
        this.error = this.$t('SettingsForm.MaxLength', { max: 128 })
        return
      }
      const snapshot = emailTestSnapshot(this.settingsEditorContext?.getValues() || {}, recipient)
      const version = ++this.requestVersion
      this.pending = true
      try {
        await this.settingsEditorContext?.validateFields(Object.keys(snapshot))
        if (version !== this.requestVersion || this.isDisabled || this.submitting) return
        const current = emailTestSnapshot(
          this.settingsEditorContext?.getValues() || {},
          this.value.trim()
        )
        if (!isEqual(snapshot, current)) {
          this.error = this.$t('EmailSettings.TestDraftChanged')
          return
        }
        // Do not fall back to an older saved CA while a replacement is being
        // read, parsed or rejected. Test only a complete, validated snapshot.
        if (
          isEmailCertificateRequired(snapshot) &&
          !isValidEmailCertificate(snapshot.EMAIL_CACERT_CONTENT)
        ) {
          const certificate = snapshot.EMAIL_CACERT_CONTENT
          this.error = this.$t(
            certificate?.content || certificate?.invalid
              ? 'SettingsCertificate.ValidRequired'
              : 'SettingsCertificate.Required'
          )
          return
        }
        const response = await testEmailSetting(toEmailTestPayload(snapshot, encryptPassword))
        if (version === this.requestVersion) {
          this.$message.success(response.msg || this.$t('EmailSettings.TestSent'))
        }
      } catch (error) {
        if (version === this.requestVersion) {
          this.error = emailTestErrorMessage(error, this.$t)
        }
      } finally {
        if (version === this.requestVersion) this.pending = false
      }
    }
  }
}
</script>

<style scoped>
.email-test__help,
.email-test__error {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  word-break: normal;
  overflow-wrap: anywhere;
}
.email-test__help {
  color: var(--color-text-secondary);
}
.email-test__error {
  color: var(--el-color-danger);
}
.email-test__control {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  width: max-content;
  max-width: 100%;
  min-width: 0;
}
.email-test__control > .email-test-input {
  flex: 0 1 var(--settings-control-width, 350px);
  width: var(--settings-control-width, 350px);
  max-width: 100%;
  min-width: 0;
}
.email-test__control > .el-button {
  flex-shrink: 0;
  margin: 0;
}
.email-test__send-icon {
  width: 14px;
  height: 14px;
  flex: 0 0 14px;
  margin-inline-end: 6px;
}
</style>
