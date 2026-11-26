<template>
  <div
    class="auth-security-form"
    @mousedown.capture="preventLabelActivation"
    @click.capture="preventLabelActivation"
  >
    <DataForm
      v-if="!loading"
      v-bind="forwardedAttrs"
      ref="dataForm"
      :fields="totalFields"
      :form="iForm"
      :server-errors="serverErrors"
      :collapsed-fields="collapsedFields"
      :field-groups="fieldGroups"
      :disabled="!canSubmit"
      :has-buttons="false"
      label-position="left"
      hide-required-asterisk
      @submit="handleSubmit"
      @invalid="handleInvalid"
      @update:form="groupForm = $event"
    >
      <template v-for="group in groups" :key="group.name" #[`id:${group.name}`]>
        <div class="auth-section-heading">
          <h3>{{ $t(group.title) }}</h3>
          <p class="auth-section-description">{{ $t(`${group.title}Help`) }}</p>
        </div>
      </template>
      <template #id:SECURITY_MFA_AUTH_ENABLED_FOR_THIRD_PARTY>
        <div class="auth-mfa-section-divider" role="separator" />
      </template>
      <template #id:SECURITY_MFA_BY_EMAIL>
        <div class="auth-mfa-section-divider" role="separator" />
      </template>
    </DataForm>
    <div
      v-if="!loading"
      ref="saveBar"
      class="auth-actions"
      :class="{
        'auth-actions--hidden': !hasUnsavedChanges,
        'auth-actions--warning': unsavedWarning
      }"
      :aria-hidden="!hasUnsavedChanges"
      :inert="!hasUnsavedChanges"
    >
      <span class="auth-save-hint" :title="$t('SecurityAuthLayout.SaveHint')">{{
        $t('SecurityAuthLayout.SaveHint')
      }}</span>
      <div class="auth-actions-buttons">
        <el-button link :disabled="isSubmitting" @click="resetSettings">{{
          $t('SecurityAuthLayout.Reset')
        }}</el-button>
        <el-button
          type="primary"
          size="small"
          :disabled="!canSubmit || isSubmitting"
          :loading="isSubmitting"
          @click="$refs.dataForm.submitForm('form')"
        >
          {{ $t('SecurityAuthLayout.Save') }}
        </el-button>
      </div>
    </div>
  </div>
</template>

<script>
import AutoDataForm from '@/components/Form/AutoDataForm'
import DataForm from '@/components/Form/DataForm/index.vue'
import AuthFormRenderer from './AuthFormRenderer.vue'

// Reuse metadata, validation and the single flat form model. This template is
// selected only by Auth.vue; other settings pages keep the standard form.
export default {
  name: 'SecurityAuthDataForm',
  extends: AutoDataForm,
  components: {
    DataForm: {
      ...DataForm,
      name: 'SecurityAuthDataFormFields',
      components: { ...DataForm.components, ElFormRender: AuthFormRenderer }
    }
  },
  props: {
    isSubmitting: Boolean,
    canSubmit: { type: Boolean, default: true }
  },
  data() {
    return {
      savedValues: null,
      unsavedWarning: false,
      unsavedWarningTimer: null,
      unsavedWarningAnimation: null,
      unsavedGuardActive: false,
      unsavedGuardsInstalled: false,
      removeUnsavedRouteGuard: null
    }
  },
  computed: {
    hasUnsavedChanges() {
      if (this.loading || this.savedValues === null || this.groupForm === null) return false
      return Object.keys(this.getChangedValues(this.groupForm)).length > 0
    }
  },
  watch: {
    hasUnsavedChanges: {
      flush: 'sync',
      handler(dirty) {
        if (!dirty) {
          this.clearUnsavedFeedback()
        }
        this.syncUnsavedGuards()
      }
    }
  },
  mounted() {
    this.activateUnsavedGuard()
  },
  activated() {
    this.activateUnsavedGuard()
  },
  deactivated() {
    this.deactivateUnsavedGuard()
  },
  beforeUnmount() {
    this.deactivateUnsavedGuard()
  },
  methods: {
    activateUnsavedGuard() {
      this.unsavedGuardActive = true
      this.syncUnsavedGuards()
    },
    deactivateUnsavedGuard() {
      this.unsavedGuardActive = false
      this.syncUnsavedGuards()
      this.clearUnsavedFeedback()
    },
    syncUnsavedGuards() {
      const install = this.unsavedGuardActive && this.hasUnsavedChanges
      if (install === this.unsavedGuardsInstalled) return
      this.unsavedGuardsInstalled = install
      if (install) {
        // Capture before menus/tabs mutate their local state or start navigation.
        document.addEventListener('click', this.guardUnsavedAction, true)
        document.addEventListener('keydown', this.guardUnsavedAction, true)
        window.addEventListener('beforeunload', this.guardUnsavedUnload)
        this.removeUnsavedRouteGuard = this.$router?.beforeEach((to, from) => {
          if (this.unsavedGuardActive && this.hasUnsavedChanges && to.fullPath !== from.fullPath) {
            this.highlightUnsavedChanges()
            return false
          }
        })
      } else {
        document.removeEventListener('click', this.guardUnsavedAction, true)
        document.removeEventListener('keydown', this.guardUnsavedAction, true)
        window.removeEventListener('beforeunload', this.guardUnsavedUnload)
        this.removeUnsavedRouteGuard?.()
        this.removeUnsavedRouteGuard = null
      }
    },
    guardUnsavedAction(event) {
      if (!this.unsavedGuardActive || !this.hasUnsavedChanges) return
      const target = event.target
      if (!target?.closest) return
      // Saving can require identity verification; unlocking must also stay usable.
      if (
        (this.isSubmitting && target.closest('.user-confirm-dialog')) ||
        target.closest('.web-session-lock-shield[open]')
      ) {
        return
      }
      // Keep editing and the two draft-resolution actions available.
      if (
        this.$el.contains(target) &&
        (target.closest('.auth-actions-buttons') ||
          (target.closest('.el-form-item') && !target.closest('a')))
      ) {
        return
      }
      const action = target.closest(
        'button, a, [role="button"], [role="link"], [role="tab"], [role^="menuitem"], input[type="submit"], input[type="button"], input[type="reset"], .el-sub-menu__title'
      )
      if (!action || action.closest('[disabled], [aria-disabled="true"], .is-disabled')) return
      if (event.type === 'keydown') {
        const activation = ['Enter', ' '].includes(event.key)
        const tabNavigation =
          action.getAttribute('role') === 'tab' &&
          ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)
        if (!activation && !tabNavigation) return
      }
      event.preventDefault()
      event.stopImmediatePropagation()
      this.highlightUnsavedChanges()
    },
    guardUnsavedUnload(event) {
      if (!this.unsavedGuardActive || !this.hasUnsavedChanges) return
      this.highlightUnsavedChanges()
      event.preventDefault()
      event.returnValue = ''
    },
    highlightUnsavedChanges() {
      this.clearUnsavedFeedback()
      this.unsavedWarning = true
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        this.unsavedWarningAnimation = this.$refs.saveBar?.animate(
          [0, -4, 4, -3, 3, 0].map((offset) => ({ transform: `translateX(${offset}px)` })),
          { duration: 360, easing: 'ease-in-out' }
        )
      }
      // The feedback expires independently of the unsaved-changes protection.
      this.unsavedWarningTimer = setTimeout(this.clearUnsavedFeedback, 1000)
    },
    clearUnsavedFeedback() {
      clearTimeout(this.unsavedWarningTimer)
      this.unsavedWarningTimer = null
      this.unsavedWarningAnimation?.cancel()
      this.unsavedWarningAnimation = null
      this.unsavedWarning = false
    },
    async optionUrlMetaAndGenerateColumns() {
      await AutoDataForm.methods.optionUrlMetaAndGenerateColumns.call(this)
      if (this.dataForm) this.savedValues = _.cloneDeep(this.dataForm.getFormValue())
    },
    normalizeComparisonValues(values) {
      const normalized = { ...values }
      // Numeric inputs emit strings, and MFA method order does not change policy.
      for (const name of [
        'SECURITY_UNCOMMON_USERS_TTL',
        'SECURITY_MFA_VERIFY_TTL',
        'OTP_VALID_WINDOW'
      ]) {
        const value = normalized[name]
        if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
          normalized[name] = Number(value)
        }
      }
      if (Array.isArray(normalized.SECURITY_MFA_METHODS)) {
        normalized.SECURITY_MFA_METHODS = [...normalized.SECURITY_MFA_METHODS].sort()
      }
      return normalized
    },
    getChangedValues(values = this.dataForm.getFormValue()) {
      if (this.savedValues === null) return {}
      const current = this.normalizeComparisonValues(values)
      const saved = this.normalizeComparisonValues(this.savedValues)
      return _.cloneDeep(
        Object.fromEntries(
          Object.entries(values).filter(([name]) => !_.isEqual(current[name], saved[name]))
        )
      )
    },
    generateColumns() {
      AutoDataForm.methods.generateColumns.call(this)
      // The local MFA selector owns its explanation above the checkbox options.
      const methodsField = this.totalFields.find((field) => field.id === 'SECURITY_MFA_METHODS')
      if (methodsField) methodsField.helpText = ''
    },
    preventLabelActivation(event) {
      const label = event.target.closest?.('.el-form-item__label')
      // Switch labels use native activation; other field headings remain display-only.
      if (label && !label.closest?.('.auth-row--switch')) event.preventDefault()
    },
    resetSettings() {
      this.clearAllFieldErrors()
      this.dataForm.resetForm()
    },
    acceptSavedValues(response, submittedValues) {
      const renderer = this.dataForm.elForm
      const current = renderer.getFormValue()
      const currentComparable = this.normalizeComparisonValues(current)
      const submittedComparable = this.normalizeComparisonValues(submittedValues)
      const unpack = (value) => {
        if (Array.isArray(value)) return value.map(unpack)
        return value && typeof value === 'object' && 'value' in value ? value.value : value
      }
      const confirmed = {}
      const updates = {}
      const acceptedFields = []
      for (const [name, value] of Object.entries(submittedValues)) {
        confirmed[name] = _.cloneDeep(
          unpack(Object.hasOwn(response, name) ? response[name] : value)
        )
        // Keep edits made during the request, including edits to the same field.
        if (_.isEqual(currentComparable[name], submittedComparable[name])) {
          acceptedFields.push(name)
          if (!_.isEqual(current[name], confirmed[name])) updates[name] = confirmed[name]
        }
      }
      if (Object.keys(updates).length) renderer.updateForm(updates)
      this.savedValues = { ...this.savedValues, ...confirmed }
      renderer.initValue = { ...renderer.initValue, ..._.cloneDeep(confirmed) }
      this.groupForm = renderer.getFormValue()
      if (acceptedFields.length) {
        const errors = { ...this.serverErrors }
        acceptedFields.forEach((name) => delete errors[name])
        this.serverErrors = errors
        this._getElFormInstance()?.clearValidate(acceptedFields)
      }
    },
    handleInvalid(...args) {
      const errors = this._getElFormInstance()?.fields || []
      this.revealErrors(
        errors.filter((field) => field.validateState === 'error').map((field) => field.prop)
      )
      this.$emit('invalid', ...args)
    },
    setErrors(errors) {
      AutoDataForm.methods.setErrors.call(this, errors)
      this.revealErrors(Object.keys(errors))
    },
    revealErrors(fields) {
      this.groups.forEach((group) => {
        if (group.fields.some((field) => fields.includes(field.id))) {
          this.collapsedGroups[group.name] = false
        }
      })
      this.$nextTick(() => {
        this.$el.querySelector('.is-error')?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      })
    }
  }
}
</script>

<style lang="scss" scoped>
.auth-security-form {
  container: auth-security / inline-size;
  min-width: 0;
  color: var(--color-text-primary);
}

.auth-security-form :deep(.form-fields.el-form) {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: start;
  gap: 20px;
  padding: 0;
  margin: 0;

  .auth-settings-column {
    display: flex;
    flex-direction: column;
    gap: 20px;
    min-width: 0;
  }

  .form-section-card {
    container: auth-card / inline-size;
    min-width: 0;
    margin: 0;
    overflow: hidden;
    border-radius: 8px;
    background: var(--el-bg-color, #fff);
  }

  .form-section-card__header {
    padding: 22px 26px 0;
    background: transparent;
  }

  .form-section-card__body {
    display: flex;
    flex-direction: column;
    gap: 26px;
    padding: 22px 26px 25px;
    border: 0;
  }

  // OTP and MFA keep denser field spacing.
  .auth-settings-column--general .form-section-card:nth-of-type(3) .form-section-card__body,
  .auth-settings-column--mfa .form-section-card__body {
    gap: 20px;
  }

  .el-form-item {
    display: flex;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    column-gap: 22px;
    row-gap: 5px;
    padding: 0;
    margin: 0;
    border-top: 0;
  }

  .el-form-item__label {
    flex: 0 1 auto;
    align-self: flex-start;
    display: flex;
    align-items: baseline;
    justify-content: flex-start;
    width: auto !important;
    min-width: 0;
    max-width: 100%;
    min-height: 0;
    padding: 0;
    margin: 0;
    text-align: start;
    font-weight: 400;
    line-height: 24px;
    white-space: nowrap;

    > span {
      display: block;
      min-width: 0;
      overflow: hidden;
      line-height: inherit;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  .el-form-item__content {
    display: contents;
    margin: 0 !important;

    > .el-switch,
    > .el-input,
    > .el-radio-group,
    > .mfa-method-select:not(.help-block) {
      flex: 0 1 auto;
      align-self: flex-start;
      // A lone control on a wrapped line starts at the label's left edge.
      margin-inline-start: 0;
      max-width: 100%;
      min-width: 0;
    }

    > .el-input {
      width: 144px;
    }

    > .el-switch {
      height: 24px;
      line-height: 24px;
    }

    > .help-block {
      flex: 0 0 100%;
      min-width: 0;
      max-width: 100%;
      margin: 0;
      font-size: 12px;
      line-height: 1.6;
      color: var(--color-text-secondary);
      overflow-wrap: anywhere;
    }

    > .el-form-item__error {
      position: static;
      flex: 0 0 100%;
      min-width: 0;
      max-width: 100%;
      padding-top: 4px;
      line-height: 1.5;
      overflow-wrap: anywhere;
    }
  }

  .auth-row--switch {
    .el-form-item__label {
      box-sizing: border-box;
      min-width: 50%;
      cursor: pointer;

      > span {
        flex: 0 0 auto;
        max-width: 100%;
      }
    }

    &:has(.el-switch.is-disabled) .el-form-item__label {
      cursor: not-allowed;
    }

    .el-switch:not(.is-disabled) {
      &,
      .el-switch__core,
      .el-switch__action {
        cursor: pointer;
      }
    }
  }

  // Multiple choices use a full-width block below their label and explanation.
  .auth-row--wide {
    .el-form-item__label {
      flex-basis: 100%;
    }

    .el-form-item__content > .mfa-method-select:not(.help-block) {
      flex-basis: 100%;
      width: 100%;
      margin-top: 8px;
    }
  }

  .el-radio-group {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 8px;
  }

  .auth-row--radio {
    .el-form-item__label {
      flex-basis: 100%;
    }

    .el-form-item__content > .el-radio-group {
      flex: 0 0 100%;
      flex-direction: column;
      align-items: stretch;
      width: 100%;
      margin-top: 4px;
      gap: 4px;
    }

    .el-radio.el-radio--small {
      --el-radio-font-size: 13px;
      --el-radio-text-color: var(--color-text-primary);
      box-sizing: border-box;
      align-items: flex-start;
      height: auto;
      min-height: 44px;
      min-width: 0;
      width: 100%;
      max-width: 100%;
      margin: 0;
      padding: 8px 10px;
      border: 0;
      border-radius: 4px;
      background: transparent;
      white-space: normal;
      line-height: 20px;
      transition: background-color 150ms ease;

      &:not(.is-disabled):hover {
        background-color: var(--el-fill-color-lighter);
      }

      &.is-checked:not(.is-disabled) {
        background-color: var(--el-fill-color-light);

        &:hover {
          background-color: var(--el-fill-color);
        }
      }

      .el-radio__inner {
        width: 14px;
        height: 14px;
      }

      .el-radio__label {
        flex: 1;
        padding-block: 0;
        padding-inline-start: 8px;
        font-size: 13px;
        line-height: 20px;
      }

      .el-radio__input.is-checked:not(.is-disabled) {
        .el-radio__inner {
          background: var(--el-bg-color);

          &::after {
            width: 6px;
            height: 6px;
            background: var(--el-color-primary);
          }
        }

        + .el-radio__label {
          color: var(--color-text-primary);
        }
      }
    }

    .el-radio__input {
      display: inline-flex;
      align-items: center;
      flex: 0 0 auto;
      height: 20px;
    }
  }

  .el-radio__label,
  .el-checkbox__label {
    min-width: 0;
    white-space: normal;
    overflow: visible;
    overflow-wrap: anywhere;
    line-height: 1.5;
  }

  .el-input-group__append {
    padding-inline: 10px;
    white-space: nowrap;
  }

  .el-input__wrapper {
    border-radius: 4px;
  }

  .el-input-group--append > .el-input__wrapper {
    border-start-end-radius: 0;
    border-end-end-radius: 0;
  }

  .el-input-group__append {
    border-start-end-radius: 4px;
    border-end-end-radius: 4px;
  }

  .el-form-item-OTP_ISSUER_NAME .el-input {
    width: 230px;
  }
}

.auth-section-heading {
  padding-bottom: 8px;
  border-bottom: 1px solid var(--el-border-color-light);

  h3 {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }
}

.auth-section-description,
.auth-save-hint {
  color: var(--color-text-secondary);
  font-size: 12px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.auth-section-description {
  margin: 5px 0 0;
}

.auth-save-hint {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: #000;
  font-size: 13px;
  font-weight: 400;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.auth-mfa-section-divider {
  flex: 0 0 auto;
  border-top: 1px solid var(--el-border-color-light);
}

.auth-actions {
  position: sticky;
  bottom: 16px;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: nowrap;
  gap: 12px 20px;
  box-sizing: border-box;
  width: calc(100% - 32px);
  margin-top: 20px;
  margin-inline: auto;
  padding: 16px 24px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 8px;
  background: var(--el-bg-color, #fff);
  box-shadow:
    0 6px 24px rgb(0 0 0 / 10%),
    0 2px 6px rgb(0 0 0 / 5%);
  transition:
    background-color 400ms ease-out,
    border-color 400ms ease-out;
}

// Retain the footer's space so hiding it never changes scroll position or width.
.auth-actions--hidden {
  visibility: hidden;
  // Child buttons transition visibility; hide their entire subtree immediately.
  opacity: 0;
  pointer-events: none;
  transition: none;
}

.auth-actions--warning {
  border-color: #f46767;
  background: #fff3f3;
  transition-duration: 0s;
}

.auth-actions-buttons {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  flex-wrap: nowrap;
  gap: 24px;
  margin-inline-start: auto;

  .el-button {
    height: auto;
    min-height: 32px;
    margin: 0;
    white-space: nowrap;
    line-height: 1.5;
  }

  .el-button.is-link {
    font-size: 13px;
  }

  .el-button--primary {
    // Match the primary create action in the role-list toolbar.
    height: 30px;
    min-height: 30px;
    padding: 8px 12px;
    border-radius: var(--list-corner-radius, 4px);
    font-size: 12px;
    line-height: 1.3;
    white-space: nowrap;
  }
}

@media (prefers-reduced-motion: reduce) {
  .auth-actions {
    transition: none;
  }
}

@container auth-security (max-width: 960px) {
  .auth-security-form :deep(.form-fields.el-form) {
    grid-template-columns: minmax(0, 1fr);
  }
}

@container auth-card (max-width: 560px) {
  .auth-security-form :deep(.form-fields.el-form) {
    .form-section-card__header {
      padding: 20px 20px 0;
    }
    .form-section-card__body {
      padding: 20px;
    }
    .el-form-item {
      column-gap: 16px;
    }
  }
}

@container auth-card (max-width: 350px) {
  .auth-security-form :deep(.form-fields.el-form) {
    .form-section-card__header {
      padding: 16px 16px 0;
    }
    .form-section-card__body {
      padding: 20px 16px;
    }
  }
}

@container auth-security (max-width: 440px) {
  .auth-security-form :deep(.form-fields.el-form) {
    gap: 16px;

    .auth-settings-column {
      gap: 16px;
    }
  }

  .auth-actions {
    bottom: 12px;
    column-gap: 12px;
    width: calc(100% - 16px);
    padding: 12px 16px;
  }

  .auth-actions-buttons {
    gap: 16px;
  }
}

@container auth-security (max-width: 360px) {
  .auth-actions {
    column-gap: 6px;
    padding-inline: 8px;
  }

  .auth-actions-buttons {
    gap: 8px;

    .el-button.is-link {
      padding-inline: 0;
    }
  }
}

@media (pointer: coarse) {
  .auth-security-form :deep(.el-switch) {
    position: relative;

    &::before {
      position: absolute;
      inset: -10px -6px;
      content: '';
    }
  }

  .auth-security-form :deep(.auth-row--radio .el-radio.el-radio--small) {
    min-height: 44px;
    padding-block: 11px;
  }
}
</style>
