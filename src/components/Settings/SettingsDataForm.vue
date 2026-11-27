<template>
  <div
    class="settings-data-form"
    :class="{ 'settings-data-form--pointer': pointerInteraction }"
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
      :column-count="columnCount"
      :disabled="!canSubmit"
      :has-buttons="false"
      label-position="left"
      hide-required-asterisk
      @submit="handleSubmit"
      @invalid="handleInvalid"
      @update:form="groupForm = $event"
    >
      <template v-for="name in dividers" :key="name" #[`id:${name}`]>
        <SettingsDivider />
      </template>
      <template v-for="(_, name) in $slots" :key="name" #[name]="scope">
        <slot :name="name" v-bind="scope || {}" />
      </template>
    </DataForm>
    <SettingsSaveBar
      v-if="!loading"
      ref="saveBar"
      :dirty="hasUnsavedChanges"
      :pending="isSubmitting"
      :can-submit="canSubmit"
      @reset="resetSettings"
      @save="$refs.dataForm.submitForm('form')"
    />
  </div>
</template>

<script>
import AutoDataForm from '@/components/Form/AutoDataForm'
import DataForm from '@/components/Form/DataForm/index.vue'
import SettingsFormRenderer from './SettingsFormRenderer.vue'
import SettingsSaveBar from './SettingsSaveBar.vue'
import SettingsDivider from './SettingsDivider.vue'
import { SETTINGS_EDITOR_CONTEXT } from './context'

// Opt-in settings presentation over the existing flat form and validation model.
export default {
  name: 'SettingsDataForm',
  extends: AutoDataForm,
  components: {
    SettingsSaveBar,
    SettingsDivider,
    DataForm: {
      ...DataForm,
      name: 'SettingsDataFormFields',
      components: { ...DataForm.components, ElFormRender: SettingsFormRenderer }
    }
  },
  props: {
    columnCount: { type: Number, default: 1, validator: (value) => [1, 2].includes(value) },
    numericFields: { type: Array, default: () => [] },
    unorderedFields: { type: Array, default: () => [] },
    dividers: { type: Array, default: () => [] },
    active: { type: Boolean, default: true },
    isSubmitting: Boolean,
    saveFields: { type: Function, default: null },
    refreshFields: { type: Function, default: null },
    canSubmit: { type: Boolean, default: true }
  },
  provide() {
    return {
      [SETTINGS_EDITOR_CONTEXT]: {
        saveFields: (values) => this.saveFields(values),
        refreshFields: (names) => this.refreshFields(names),
        isSubmitting: () => this.isSubmitting,
        canSubmit: () => this.canSubmit,
        register: (ownsTarget) => {
          this.editorGuards.add(ownsTarget)
          return () => this.editorGuards.delete(ownsTarget)
        }
      }
    }
  },
  data() {
    return {
      savedValues: null,
      unsavedGuardActive: false,
      unsavedGuardsInstalled: false,
      removeUnsavedRouteGuard: null,
      editorGuards: new Set(),
      pointerInteraction: false
    }
  },
  computed: {
    fieldGroups() {
      const options = new Map(
        (Array.isArray(this.fields) ? this.fields : [])
          .filter(Array.isArray)
          .map(([title, , options = {}]) => [title, options])
      )
      const groups = new Map(this.groups.map((group) => [group.name, group]))
      return AutoDataForm.computed.fieldGroups.call(this).map((group) => {
        const title = groups.get(group.id).title
        const { description = '', column = 0, compact = false } = options.get(title) || {}
        return { ...group, title, description, column, compact }
      })
    },
    hasUnsavedChanges() {
      if (this.loading || this.savedValues === null || this.groupForm === null) return false
      return Object.keys(this.getChangedValues(this.groupForm)).length > 0
    }
  },
  watch: {
    active() {
      this.syncUnsavedGuards()
      if (!this.active) this.clearUnsavedFeedback()
    },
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
    document.addEventListener('pointerdown', this.trackInputMethod, true)
    document.addEventListener('keydown', this.trackInputMethod, true)
    this.activateUnsavedGuard()
  },
  activated() {
    this.activateUnsavedGuard()
  },
  deactivated() {
    this.deactivateUnsavedGuard()
  },
  beforeUnmount() {
    document.removeEventListener('pointerdown', this.trackInputMethod, true)
    document.removeEventListener('keydown', this.trackInputMethod, true)
    this.deactivateUnsavedGuard()
  },
  methods: {
    trackInputMethod(event) {
      // Teleported dialogs restore focus to their entry on close. Keep that
      // focus for keyboard navigation, without a lingering ring after a click.
      if (event.type === 'pointerdown') {
        this.pointerInteraction = true
      } else if (event.key !== 'Escape' && !event.altKey && !event.ctrlKey && !event.metaKey) {
        const editingText = event.target?.closest?.(
          'input, textarea, [role="textbox"], [contenteditable="true"], [contenteditable=""]'
        )
        // Typing in a pointer-opened dialog is text editing, not keyboard
        // navigation to its entry. Preserve the entry's modality on Escape.
        if (
          event.key === 'Tab' ||
          (!editingText &&
            [
              'Enter',
              ' ',
              'ArrowLeft',
              'ArrowRight',
              'ArrowUp',
              'ArrowDown',
              'Home',
              'End'
            ].includes(event.key))
        ) {
          this.pointerInteraction = false
        }
      }
    },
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
      const install = this.active && this.unsavedGuardActive && this.hasUnsavedChanges
      if (install === this.unsavedGuardsInstalled) return
      this.unsavedGuardsInstalled = install
      if (install) {
        // Capture before menus/tabs mutate their local state or start navigation.
        document.addEventListener('click', this.guardUnsavedAction, true)
        document.addEventListener('keydown', this.guardUnsavedAction, true)
        window.addEventListener('beforeunload', this.guardUnsavedUnload)
        this.removeUnsavedRouteGuard = this.$router?.beforeEach((to, from) => {
          if (
            this.active &&
            this.unsavedGuardActive &&
            this.hasUnsavedChanges &&
            to.fullPath !== from.fullPath
          ) {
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
      if (!this.active || !this.unsavedGuardActive || !this.hasUnsavedChanges) return
      const target = event.target
      if (!target?.closest) return
      if (this.editorGuards && [...this.editorGuards].some((ownsTarget) => ownsTarget(target))) {
        return
      }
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
        (target.closest('.settings-save-bar__buttons') ||
          (target.closest('.el-form-item') && !target.closest('a, .settings-row--action')))
      ) {
        return
      }
      const action = target.closest(
        'button, a, [role="button"], [role="link"], [role="tab"], [role^="menuitem"], input[type="submit"], input[type="button"], input[type="reset"], .el-sub-menu__title'
      )
      // Custom fields can forward disabled="false" to a plain div. Only native
      // disabled controls (and explicit accessibility states) disable an action.
      if (!action || action.closest(':disabled, [aria-disabled="true"], .is-disabled')) return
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
      if (!this.active || !this.unsavedGuardActive || !this.hasUnsavedChanges) return
      this.highlightUnsavedChanges()
      event.preventDefault()
      event.returnValue = ''
    },
    highlightUnsavedChanges() {
      this.$refs.saveBar?.highlight()
    },
    clearUnsavedFeedback() {
      this.$refs.saveBar?.clearFeedback()
    },
    async optionUrlMetaAndGenerateColumns() {
      await AutoDataForm.methods.optionUrlMetaAndGenerateColumns.call(this)
      if (this.dataForm) this.savedValues = _.cloneDeep(this.dataForm.getFormValue())
    },
    normalizeComparisonValues(values) {
      const normalized = { ...values }
      for (const name of this.numericFields) {
        const value = normalized[name]
        if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
          normalized[name] = Number(value)
        }
      }
      for (const name of this.unorderedFields) {
        if (Array.isArray(normalized[name])) normalized[name] = [...normalized[name]].sort()
      }
      return normalized
    },
    getChangedValues(values = this.dataForm.getFormValue()) {
      if (this.savedValues === null) return {}
      const current = this.normalizeComparisonValues(values)
      const saved = this.normalizeComparisonValues(this.savedValues)
      return _.cloneDeep(
        Object.fromEntries(
          Object.entries(values).filter(
            ([name]) =>
              this.fieldsMeta?.[name]?.persist !== false && !_.isEqual(current[name], saved[name])
          )
        )
      )
    },
    generateColumns() {
      AutoDataForm.methods.generateColumns.call(this)
      // An explicit empty explanation suppresses backend help for custom widgets
      // that render their own explanation. Other forms keep their existing behavior.
      for (const field of this.totalFields) {
        const meta = this.fieldsMeta[field.id]
        if (meta && Object.hasOwn(meta, 'helpText')) field.helpText = meta.helpText
      }
    },
    preventLabelActivation(event) {
      const label = event.target.closest?.('.el-form-item__label')
      // Switch labels use native activation; other field headings remain display-only.
      if (label && !label.closest?.('.settings-row--switch')) event.preventDefault()
    },
    resetSettings() {
      this.clearAllFieldErrors()
      this.dataForm.resetForm()
    },
    acceptSavedValues(response, submittedValues, submittedDraft = submittedValues) {
      const renderer = this.dataForm.elForm
      const current = renderer.getFormValue()
      const currentComparable = this.normalizeComparisonValues(current)
      const submittedComparable = this.normalizeComparisonValues(submittedDraft)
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
.settings-data-form {
  container: settings-form / inline-size;
  min-width: 0;
  color: var(--color-text-primary);
}

.settings-data-form--pointer :deep(:is(.settings-count-link, .settings-manage-button):focus) {
  outline: none;
}

.settings-data-form :deep(.form-fields.el-form) {
  .settings-manage-button.el-button {
    border-radius: var(--list-corner-radius, 4px);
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

    > :not(.help-block):not(.el-form-item__error) {
      flex: 0 1 auto;
      align-self: flex-start;
      // A lone control on a wrapped line starts at the label's left edge.
      margin-inline-start: 0;
      max-width: 100%;
      min-width: 0;
    }

    > .el-input {
      width: var(--settings-control-width, 230px);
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
      // Let CJK descriptions wrap naturally instead of inheriting keep-all.
      word-break: normal;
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

  .settings-row--switch {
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
  .settings-row--wide {
    .el-form-item__label {
      flex-basis: 100%;
    }

    .el-form-item__content > :not(.help-block):not(.el-form-item__error) {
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

  .settings-row--radio {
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
  }

  .el-radio__label,
  .el-checkbox__label {
    min-width: 0;
    white-space: normal;
    overflow: visible;
    overflow-wrap: anywhere;
    line-height: 1.5;
  }

  // List settings retain the existing tag editor, with the same field states.
  .filter-field {
    border-radius: 4px;
    border-color: var(--el-border-color);
    background: var(--el-fill-color-blank);
    transition: border-color var(--el-transition-duration-fast);

    &:hover {
      border-color: var(--el-border-color-hover);
    }

    &:focus-within {
      border-color: var(--el-color-primary);
    }

    .el-tag {
      min-width: 0;
      max-width: calc(100% - 10px);
    }

    .el-tag__content {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  }

  .el-form-item.is-error .filter-field {
    border-color: var(--el-color-danger);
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

  // Avoid stacking Element Plus's error inset shadow over our single border.
  .el-form-item.is-error .el-input__wrapper {
    border-width: 1px;
    box-shadow: none;
  }
}

@container settings-card (max-width: 560px) {
  .settings-data-form :deep(.form-fields.el-form .el-form-item) {
    column-gap: 16px;
  }
}

@media (pointer: coarse) {
  .settings-data-form :deep(.el-switch) {
    position: relative;

    &::before {
      position: absolute;
      inset: -10px -6px;
      content: '';
    }
  }
}
</style>
