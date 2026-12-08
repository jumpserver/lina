<template>
  <div class="settings-password-input" :style="controlStyle">
    <div class="settings-password-input__editor">
      <SettingsInput
        v-bind="$attrs"
        ref="input"
        :value="value"
        :disabled="isDisabled"
        :readonly="readonly"
        :maxlength="maxlength"
        :aria-label="label"
        :placeholder="placeholder || $t('SettingsPassword.EnterPassword')"
        type="password"
        show-password
        autocomplete="new-password"
        @input="updateValue"
      />
      <el-button
        v-if="configuredState === true && clearPassword"
        class="settings-password-input__clear"
        link
        :disabled="isDisabled || readonly || pending"
        :aria-label="`${$t('Clear')} ${label}`"
        @click="openClear"
      >
        <el-icon aria-hidden="true"><Close /></el-icon>
        <span class="settings-password-input__clear-label">{{ $t('Clear') }}</span>
      </el-button>
    </div>
    <SettingsDialog
      :visible="clearVisible"
      :title="clearTitle || $t('SettingsPassword.ClearTitle')"
      width="440px"
      :show-close="!clearing"
      :close-on-click-modal="!clearing"
      :close-on-press-escape="!clearing"
      :before-close="beforeClearClose"
      @update:visible="setClearVisible"
      @cancel="setClearVisible(false)"
    >
      <div ref="clearBody" class="settings-password-input__clear-body">
        <p>{{ clearHelp || $t('SettingsPassword.ClearHelp') }}</p>
        <p v-if="clearError" role="alert" class="settings-password-input__error">
          {{ clearError }}
        </p>
      </div>
      <template #footer>
        <el-button
          class="dialog-cancel-action"
          :disabled="clearing"
          @click="setClearVisible(false)"
          >{{ $t('Cancel') }}</el-button
        >
        <el-button
          type="danger"
          :loading="clearing"
          :disabled="isDisabled || readonly || pending"
          @click="confirmClear"
          >{{ $t('Confirm') }}</el-button
        >
      </template>
    </SettingsDialog>
  </div>
</template>

<script>
import SettingsInput from './SettingsInput.vue'
import SettingsDialog from './SettingsDialog.vue'
import { SETTINGS_EDITOR_CONTEXT } from './context'

export default {
  name: 'SettingsPasswordInput',
  inheritAttrs: false,
  components: { SettingsInput, SettingsDialog },
  inject: { settingsEditorContext: { from: SETTINGS_EDITOR_CONTEXT, default: null } },
  props: {
    // Replacement passwords are ordinary card drafts; saved secrets never
    // return to this input. Only the independent clear command lives here.
    value: { type: String, default: '' },
    field: { type: String, default: '' },
    configured: { type: [Boolean, Function], default: null },
    clearPassword: { type: Function, default: null },
    clearTitle: { type: String, default: '' },
    clearHelp: { type: String, default: '' },
    clearFailedMessage: { type: String, default: '' },
    placeholder: { type: String, default: '' },
    label: { type: String, default: '' },
    disabled: Boolean,
    readonly: Boolean,
    maxlength: { type: [Number, String], default: undefined },
    width: { type: [Number, String], default: 'var(--settings-control-width, 230px)' }
  },
  emits: ['input'],
  data() {
    return {
      requestVersion: 0,
      clearVisible: false,
      clearing: false,
      clearError: '',
      unregisterEditor: null
    }
  },
  computed: {
    configuredState() {
      return typeof this.configured === 'function'
        ? this.configured(this.settingsEditorContext)
        : this.configured
    },
    isDisabled() {
      return this.disabled || this.settingsEditorContext?.canSubmit?.() === false
    },
    pending() {
      return this.clearing || this.settingsEditorContext?.isSubmitting?.() || false
    },
    controlStyle() {
      return {
        '--settings-password-input-width':
          typeof this.width === 'number' ? `${this.width}px` : this.width
      }
    }
  },
  mounted() {
    this.unregisterEditor = this.settingsEditorContext?.register?.(
      (target) => this.clearVisible && this.$refs.clearBody?.closest('.el-dialog')?.contains(target)
    )
  },
  deactivated() {
    this.releaseClear()
  },
  beforeUnmount() {
    this.releaseClear()
    this.unregisterEditor?.()
  },
  methods: {
    updateValue(value) {
      if (this.isDisabled || this.readonly) return
      this.$emit('input', value)
    },
    releaseClear() {
      this.requestVersion++
      this.clearVisible = false
      this.clearing = false
      this.clearError = ''
    },
    openClear() {
      if (
        this.isDisabled ||
        this.readonly ||
        this.pending ||
        this.clearVisible ||
        this.configuredState !== true ||
        !this.clearPassword
      ) {
        return
      }
      this.clearError = ''
      this.clearVisible = true
    },
    setClearVisible(visible) {
      if (!this.clearing) this.clearVisible = visible
    },
    beforeClearClose(done) {
      if (!this.clearing) done()
    },
    async confirmClear() {
      if (
        this.isDisabled ||
        this.readonly ||
        this.pending ||
        !this.clearVisible ||
        this.configuredState !== true ||
        !this.clearPassword
      ) {
        return
      }
      const version = ++this.requestVersion
      this.clearing = true
      this.clearError = ''
      try {
        // The caller reconciles the confirmed baseline while preserving any
        // replacement already typed or edited while this request was pending.
        await this.clearPassword(this.settingsEditorContext)
        if (version !== this.requestVersion) return
        this.clearVisible = false
        await this.$nextTick()
        if (version === this.requestVersion) {
          this.$refs.input?.$el?.querySelector('input')?.focus()
        }
      } catch (error) {
        if (version !== this.requestVersion) return
        const detail = error?.response?.data?.detail
        this.clearError =
          typeof detail === 'string'
            ? detail
            : this.clearFailedMessage || this.$t('SettingsPassword.ClearFailed')
      } finally {
        if (version === this.requestVersion) this.clearing = false
      }
    }
  }
}
</script>

<style scoped>
.settings-password-input {
  width: auto;
  max-width: 100%;
  min-width: 0;
}
.settings-password-input__editor {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-start;
  gap: 10px;
  min-width: 0;
}
.settings-password-input__editor > .settings-input {
  flex: 0 0 var(--settings-password-input-width);
  width: var(--settings-password-input-width);
  max-width: 100%;
  min-width: 0;
}
.settings-password-input__clear.el-button {
  --settings-action-font-weight: 400;
  flex: 0 0 auto;
  height: 28px;
  margin-inline-start: 0;
  padding: 0;
  border: 0;
  color: var(--color-text-secondary);
  background: transparent;
  text-decoration: none;
  text-underline-offset: 3px;
}
.settings-password-input__clear.el-button:not(.is-disabled):hover {
  color: var(--color-text-secondary);
  background: transparent;
}
.settings-password-input__clear :deep(.el-icon) {
  margin-inline-end: 0;
  font-size: 12px;
}
.settings-password-input__clear :deep(.el-icon svg) {
  stroke: currentColor;
  stroke-width: 32;
  stroke-linejoin: round;
}
.settings-password-input__clear.el-button .settings-password-input__clear-label {
  margin-inline-start: 2px;
}
.settings-password-input__clear.el-button:not(.is-disabled):hover
  .settings-password-input__clear-label {
  text-decoration: underline;
}
.settings-password-input__clear.el-button.is-disabled {
  color: var(--el-disabled-text-color);
}
.settings-password-input__error {
  margin: 6px 0 0;
  color: var(--el-color-danger);
  font-size: 12px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.settings-password-input__clear-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  word-break: normal;
  overflow-wrap: anywhere;
}
.settings-password-input__clear-body p {
  margin: 0;
}
.settings-password-input :deep(.settings-input--invalid .el-input__wrapper) {
  border: 1px solid var(--el-color-danger);
  box-shadow: none;
}
:global(.el-form .el-form-item.is-error .settings-password-input .el-input__wrapper) {
  border: 1px solid var(--el-color-danger);
  box-shadow: none;
}
</style>
