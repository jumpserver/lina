<template>
  <div
    class="settings-data-form"
    :class="{
      'settings-data-form--pointer': pointerInteraction,
      'settings-data-form--standard': standardLayout,
      'settings-data-form--muted-controls': mutedControls
    }"
    @click.capture="preventLabelActivation"
    @focusout.capture="finishInputEdit($event.target)"
    @keydown.capture="handleAutoSaveKey"
    @reveal-setting="revealFields([$event.detail])"
    @select-setting-section="$refs.outline?.selectTarget($event.detail)"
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
      :divider-fields="dividerDefinitions.map((divider) => divider.field)"
      :column-count="columnCount"
      :standard-layout="standardLayout"
      :wide-card-rows="wideCardRows"
      :equalize-two-columns="equalizeTwoColumns"
      :column-ratio="columnRatio"
      :first-column-max-width="firstColumnMaxWidth"
      :first-column-offset="firstColumnOffset"
      :dirty-fields="dirtyFieldNames"
      :dirty-cards="dirtyCardIds"
      :incomplete-cards="incompleteCardIds"
      :pending-card="pendingCardId"
      :warning-cards="warningCardIds"
      :auto-save-errors="autoSaveErrors"
      :disabled="!canSubmit"
      :has-buttons="false"
      label-position="left"
      hide-required-asterisk
      @submit="handleSubmit"
      @invalid="handleInvalid"
      @update:form="groupForm = $event"
      @save-card="saveCard"
      @reset-card="resetCard"
      @restore-card-defaults="resetCard($event, { defaults: true })"
      @retry-auto-save="retryAutoSave"
    >
      <template v-for="divider in dividerDefinitions" :key="divider.field" #[`id:${divider.field}`]>
        <SettingsDivider
          :divided="!fieldGroups.some((group) => group.id === divider.field)"
          :title="divider.title ? $t(divider.title) : ''"
          :description="divider.description ? $t(divider.description) : ''"
        />
      </template>
      <template v-for="(_, name) in $slots" :key="name" #[name]="scope">
        <slot :name="name" v-bind="scope || {}" />
      </template>
    </DataForm>
    <SettingsFormOutline
      v-if="standardLayout && showOutline && formSections.size > 1"
      ref="outline"
      :sections="formSections"
    />
    <SettingsSaveBar
      v-if="!loading && showSaveBar"
      ref="saveBar"
      :dirty="hasUnsavedChanges"
      :reset-label="$t('Cancel')"
      :pending="isSubmitting"
      :can-submit="canSubmit"
      @reset="resetSettings"
      @save="$refs.dataForm.submitForm('form')"
    />
  </div>
</template>

<script>
import { shallowReactive } from 'vue'
import AutoDataForm from '@/components/Form/AutoDataForm'
import DataForm from '@/components/Form/DataForm/index.vue'
import SettingsFormRenderer from './SettingsFormRenderer.vue'
import SettingsFormOutline from './SettingsFormOutline.vue'
import SettingsSaveBar from './SettingsSaveBar.vue'
import SettingsDivider from './SettingsDivider.vue'
import inputModality from './inputModality'
import './controlStyles.scss'
import saveStrategy from './saveStrategy'
import { SETTINGS_EDITOR_CONTEXT, SETTINGS_FORM_SECTIONS } from './context'
import * as _ from 'lodash-es'

// Opt-in settings presentation over the existing flat form and validation model.
export default {
  name: 'SettingsDataForm',
  extends: AutoDataForm,
  mixins: [inputModality, saveStrategy],
  components: {
    SettingsSaveBar,
    SettingsFormOutline,
    SettingsDivider,
    DataForm: {
      ...DataForm,
      name: 'SettingsDataFormFields',
      components: { ...DataForm.components, ElFormRender: SettingsFormRenderer }
    }
  },
  inject: {
    settingsLeaveGuard: { default: null },
    willChangePageTab: { default: null }
  },
  props: {
    standardLayout: Boolean,
    initialDraft: { type: Object, default: null },
    showOutline: { type: Boolean, default: true },
    mutedControls: { type: Boolean, default: true },
    columnCount: { type: Number, validator: (value) => [1, 2, 3, 4].includes(value) },
    wideCardRows: Boolean,
    equalizeTwoColumns: Boolean,
    columnRatio: { type: Number, default: 1 },
    firstColumnMaxWidth: { type: Number, default: 0 },
    firstColumnOffset: { type: Number, default: 0 },
    showSaveBar: { type: Boolean, default: false },
    submitVisibleFieldsOnly: Boolean,
    numericFields: { type: Array, default: () => [] },
    unorderedFields: { type: Array, default: () => [] },
    dividers: { type: Array, default: () => [] },
    active: { type: Boolean, default: true },
    isSubmitting: Boolean,
    saveFields: { type: Function, default: null },
    refreshFields: { type: Function, default: null },
    runFieldAction: { type: Function, default: null },
    canSubmit: { type: Boolean, default: true }
  },
  provide() {
    return {
      [SETTINGS_FORM_SECTIONS]: this.standardLayout ? this.formSections : null,
      [SETTINGS_EDITOR_CONTEXT]: {
        finishInputEdit: this.finishInputEdit,
        saveFields: (values) => this.saveFields(values),
        refreshFields: (names, options) => this.refreshFields(names, options),
        runFieldAction: (options) => this.runFieldAction(options),
        validateFields: (fields) => this.validateSettingsFields(fields),
        setFieldError: (field, message) => {
          this.setFieldError(field, message)
          if (message) this.revealErrors([field])
        },
        isSubmitting: () => this.isSubmitting,
        isAutoSaving: () => this.autoSaveRunning,
        waitForAutoSave: () => this.waitForAutoSave(),
        canSubmit: () => this.canSubmit,
        hasUnsavedChanges: () => this.hasUnsavedChanges,
        differsFromDefaults: (names, defaults) => {
          if (!this.groupForm || this.savedValues === null) return false
          const current = this.normalizeComparisonValues(this.groupForm)
          const expected = this.normalizeComparisonValues(defaults)
          return names.some((name) => !_.isEqual(current[name], expected[name]))
        },
        getSavedValues: () => _.cloneDeep(this.savedValues || {}),
        getValues: () => _.cloneDeep(this.groupForm || {}),
        // Independent editors report only whether their own draft changed;
        // their values (especially secrets) stay out of the page's save flow.
        registerFieldDraft: (field, isDirty) => {
          const draft = { field, isDirty }
          this.fieldDrafts.add(draft)
          return () => this.fieldDrafts.delete(draft)
        },
        register: (ownsTarget) => {
          this.editorGuards.add(ownsTarget)
          return () => this.editorGuards.delete(ownsTarget)
        }
      }
    }
  },
  data() {
    return {
      formSections: shallowReactive(new Set()),
      savedValues: null,
      unsavedGuardActive: false,
      unsavedGuardsInstalled: false,
      removeUnsavedRouteGuard: null,
      editorGuards: new Set(),
      fieldDrafts: new Set()
    }
  },
  computed: {
    dividerDefinitions() {
      return this.dividers.map((divider) =>
        typeof divider === 'string' ? { field: divider } : divider
      )
    },
    fieldGroups() {
      const options = new Map(
        (Array.isArray(this.fields) ? this.fields : [])
          .filter(Array.isArray)
          .map(([title, , options = {}]) => [title, options])
      )
      const groups = new Map(this.groups.map((group) => [group.name, group]))
      return AutoDataForm.computed.fieldGroups.call(this).map((group) => {
        const title = groups.get(group.id).title
        const {
          description = '',
          descriptionSummary = '',
          headerExtra,
          column,
          wideColumn,
          compact = false,
          formCard = false,
          inlineLabels = false,
          formSections = [],
          restoreDefaultFields = [],
          disclosures = []
        } = options.get(title) || {}
        const hasDefaults =
          restoreDefaultFields.length > 0 &&
          restoreDefaultFields.every(
            (name) => group.fields.includes(name) && this.remoteMeta[name]?.default !== undefined
          )
        return {
          ...group,
          title,
          description,
          descriptionSummary,
          headerExtra,
          column,
          wideColumn,
          compact,
          formCard,
          inlineLabels,
          formSections,
          restoreDefaults: hasDefaults
            ? Object.fromEntries(
                restoreDefaultFields.map((name) => [name, this.remoteMeta[name].default])
              )
            : null,
          disclosures
        }
      })
    },
    changedFieldNames() {
      if (this.loading || this.savedValues === null || this.groupForm === null) return []
      return Object.keys(this.getChangedValues(this.groupForm))
    },
    dirtyFieldNames() {
      const names = new Set(this.changedFieldNames)
      for (const { field, isDirty } of this.fieldDrafts) {
        if (field && this.fieldsMeta[field]?.persist !== false && isDirty()) names.add(field)
      }
      return [...names].filter((name) => this.formCardFieldNames.has(name))
    },
    hasUnsavedChanges() {
      return this.manualChangedFieldNames.length > 0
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
      const install = this.active && this.unsavedGuardActive && this.hasUnsavedChanges
      if (install === this.unsavedGuardsInstalled) return
      this.unsavedGuardsInstalled = install
      if (install) {
        window.addEventListener('beforeunload', this.guardUnsavedUnload)
        if (this.settingsLeaveGuard) {
          this.removeUnsavedRouteGuard = this.settingsLeaveGuard.register({
            changesTab: this.willChangePageTab || (() => true),
            locate: this.highlightUnsavedChanges,
            discard: this.discardChanges
          })
          return
        }
        // Page tabs update their local model before the router can reject a
        // transition. Other actions, including independent dialogs, stay usable.
        document.addEventListener('click', this.guardUnsavedAction, true)
        document.addEventListener('keydown', this.guardUnsavedAction, true)
        this.removeUnsavedRouteGuard = this.$router?.beforeEach((to, from) => {
          if (
            this.active &&
            this.unsavedGuardActive &&
            this.hasUnsavedChanges &&
            (to.path !== from.path || !_.isEqual(to.query.tab, from.query.tab))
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
      const action = target.closest('.page-submenu [role="tab"]')
      // Only switching a containing page's tabs can discard this form. Tabs
      // inside a dialog or field editor, and all ordinary buttons, are local.
      if (!action?.closest('.tab-page')?.contains(this.$el)) return
      if (!action || action.closest(':disabled, [aria-disabled="true"], .is-disabled')) return
      const tabNavigation =
        event.type === 'keydown' &&
        ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)
      if (action.getAttribute('aria-selected') === 'true' && !tabNavigation) return
      if (event.type === 'keydown') {
        const activation = ['Enter', ' '].includes(event.key)
        if (!activation && !tabNavigation) return
      }
      event.preventDefault()
      event.stopImmediatePropagation()
      this.highlightUnsavedChanges()
    },
    guardUnsavedUnload(event) {
      if (!this.active || !this.unsavedGuardActive || !this.hasUnsavedChanges) return
      if (!this.settingsLeaveGuard) this.highlightUnsavedChanges()
      event.preventDefault()
      event.returnValue = ''
    },
    highlightUnsavedChanges() {
      this.$refs.saveBar?.highlight()
      this.highlightFormCards({ shake: !this.settingsLeaveGuard })
    },
    clearUnsavedFeedback() {
      this.$refs.saveBar?.clearFeedback()
      this.clearFormCardFeedback()
    },
    async optionUrlMetaAndGenerateColumns() {
      await AutoDataForm.methods.optionUrlMetaAndGenerateColumns.call(this)
      if (!this.dataForm) return
      this.savedValues = _.cloneDeep(this.dataForm.getFormValue())
      // Seed a manual edit after recording the server values so Cancel restores them.
      if (this.initialDraft && this.canSubmit && this.saveMode === 'manual') {
        this.dataForm.elForm.updateForm(this.initialDraft)
      }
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
          Object.entries(values).filter(([name]) => {
            const meta = this.fieldsMeta?.[name]
            if (meta?.persist === false || _.isEqual(current[name], saved[name])) return false
            if (!this.submitVisibleFieldsOnly || !meta?.hidden) return true
            return typeof meta.hidden === 'function' && !meta.hidden(this.groupForm || values)
          })
        )
      )
    },
    generateColumns() {
      AutoDataForm.methods.generateColumns.call(this)
      // Settings fields show help below the control. Custom widgets can supply
      // an empty helpText when they already render their own instructions.
      for (const field of this.totalFields) {
        const meta = this.fieldsMeta[field.id]
        const remoteHelp = this.remoteMeta[field.id]?.help_text
        field.helpText =
          meta?.helpText ??
          field.helpText ??
          field.helpTip ??
          (typeof remoteHelp === 'string' ? remoteHelp.replace(/^\*/, '') : '')
        delete field.helpTip
      }
    },
    preventLabelActivation(event) {
      // The indicator owns its tooltip focus and prevents label activation.
      if (event.target.closest?.('.settings-field-dirty')) return
      const label = event.target.closest?.('.el-form-item__label')
      // Cancel only the label's forwarded click. Let mousedown blur the previous
      // editor naturally, while display-only labels never focus their own value.
      // Switch labels keep their native activation.
      if (label && !label.closest?.('.settings-row--switch, .settings-row--inline-checkbox')) {
        event.preventDefault()
      }
    },
    discardChanges() {
      if (this.saveMode === 'manual') {
        this.failedValidationCards.clear()
        this.resetSettings()
      } else {
        for (const id of this.dirtyCardIds) this.resetCard(id)
      }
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
    revealFields(fields) {
      this.$refs.dataForm?.elForm?.revealFields?.(fields)
      this.groups.forEach((group) => {
        if (group.fields.some((field) => fields.includes(field.id))) {
          this.collapsedGroups[group.name] = false
          const section = this.groupSections[group.name]
          if (section) this.collapsedSections[section] = false
        }
      })
    },
    revealErrors(fields) {
      this.revealFields(fields)
      this.$nextTick(() => {
        const error = [...this.$el.querySelectorAll('.is-error[data-setting-field]')].find(
          (element) =>
            fields.includes(element.dataset.settingField) && element.getClientRects().length
        )
        error?.scrollIntoView({ block: 'center', behavior: 'smooth' })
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

// Migrated settings forms share the MFA choices' neutral control surface.
// Keep validation and disabled states under each control's own rules.
.settings-data-form--muted-controls {
  --settings-control-background: var(--el-fill-color-light);
  --settings-control-hover-background: var(--el-fill-color);
}

.settings-data-form :deep(.settings-field--dirty :is(.el-input, .el-select, .el-textarea)) {
  --settings-control-background: var(--el-fill-color-blank);
  --settings-control-hover-background: var(--el-fill-color-blank);
  --el-input-bg-color: var(--el-fill-color-blank);
}

.settings-data-form :deep(.el-form-item.is-error .json-editor--settings .cm-editor) {
  border-color: var(--el-color-danger);
}

.settings-data-form--muted-controls :deep(.el-form-item:not(.is-error)) {
  .settings-select .el-select__wrapper:not(.is-disabled),
  .settings-input.el-input:not(.is-disabled):not(.settings-input--invalid):not(:focus-within)
    > .el-input__wrapper,
  .settings-number-input__control:not(.is-disabled):not(:focus-within) > .el-input__wrapper,
  .settings-password-input__edit:not(.is-disabled):not(:hover):not(:active) {
    background-color: var(--settings-control-background);
  }

  .settings-select .el-select__wrapper:not(.is-disabled):hover {
    background-color: var(--settings-control-hover-background);
  }

  .settings-input.el-input:not(.is-disabled):not(.settings-input--invalid):focus-within
    > .el-input__wrapper,
  .settings-number-input__control:not(.is-disabled):focus-within > .el-input__wrapper {
    border-color: var(--el-color-primary);
    background-color: var(--el-fill-color-blank);
  }

  .settings-select .el-select__wrapper.is-focused:not(.is-disabled) {
    border-color: var(--el-border-color);
  }
}

.settings-data-form--muted-controls :deep(.settings-manage-button.el-button) {
  height: 28px;
  padding: 6px 10px;
  border-radius: var(--list-corner-radius, 4px);

  &:not(.is-disabled) {
    border: 1px solid var(--el-border-color);
    color: var(--el-button-text-color);
    background-color: var(--settings-control-background);
  }

  &:not(.is-disabled):hover {
    background-color: var(--settings-control-hover-background);
  }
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
    line-height: 24px;
    white-space: nowrap;

    > span:not(.settings-field-label-tag):not(.settings-field-dirty) {
      display: block;
      min-width: 0;
      overflow: hidden;
      line-height: inherit;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    > .settings-field-label-tag {
      flex: 0 0 auto;
      align-self: center;
      margin-inline-start: 8px;
      border-radius: var(--list-corner-radius, 4px);
      font-weight: 400;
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

      > span:not(.settings-field-label-tag):not(.settings-field-dirty) {
        flex: 0 1 auto;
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

  .el-form-item.settings-row--section-aligned {
    margin-inline-start: var(--settings-section-field-indent, 150px);
  }

  .el-form-item.settings-row--inline-checkbox {
    flex-wrap: nowrap;
    justify-content: flex-start;
    column-gap: 8px;

    .el-form-item__label {
      min-width: 0;
      cursor: pointer;
    }

    .el-checkbox {
      order: -1;
      height: 24px;
      margin: 0;
    }

    .el-checkbox__label:empty {
      display: none;
    }

    .el-checkbox__inner {
      border-radius: var(--list-corner-radius, 4px) !important;
    }

    &.checkbox-inline-help {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);

      .el-form-item__content {
        display: contents;
      }

      .el-checkbox {
        grid-area: 1 / 1;
      }

      .el-form-item__label {
        grid-area: 1 / 2;
      }

      .help-block {
        grid-column: 1 / -1;
      }
    }

    &.settings-row--status-checkbox {
      .el-form-item__label {
        cursor: default;
      }

      .el-checkbox {
        --el-checkbox-disabled-checked-input-fill: var(--color-primary);
        --el-checkbox-disabled-checked-input-border-color: var(--color-primary);
        --el-checkbox-disabled-checked-icon-color: var(--el-color-white);
      }
    }
  }

  // Align standard inputs and full-row editors to the same right edge.
  .settings-row--bounded,
  .settings-row--wide .settings-certificate-input {
    --settings-control-width: var(--settings-standard-control-width, 560px);
    --settings-wide-control-width: var(--settings-control-width);
  }

  .settings-row--wide {
    .el-form-item__label {
      flex-basis: 100%;
    }

    .el-form-item__content > :not(.help-block):not(.el-form-item__error) {
      flex-basis: var(--settings-wide-control-width, 100%);
      width: var(--settings-wide-control-width, 100%);
      margin-top: 8px;
    }
  }

  .el-radio-group {
    display: flex;
    justify-content: flex-end;
    gap: 8px;

    &:not(.settings-radio-group--inline) {
      flex-wrap: wrap;
    }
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

  .settings-form-card .el-form-item {
    row-gap: 4px;
  }

  .settings-card--inline-labels {
    --settings-form-label-width: 160px;
    --settings-form-label-gap: 22px;

    &:not([data-field-layout='stacked']) .el-form-item.settings-row--inline-checkbox {
      margin-inline-start: calc(var(--settings-form-label-width) + var(--settings-form-label-gap));
    }

    .el-form-item:not(.settings-row--wide, .settings-row--radio, .settings-row--inline-checkbox) {
      justify-content: flex-start;
      column-gap: var(--settings-form-label-gap);
      margin-inline-start: 0;

      .el-form-item__label {
        flex: 0 0 var(--settings-form-label-width);
        justify-content: flex-end;
        min-width: 0;
        max-width: 100%;
        line-height: 30px;
        text-align: end;
      }

      .el-form-item__content {
        display: flex;
        flex: 1 1 var(--settings-field-content-min-width, var(--settings-control-width, 230px));
        flex-direction: column;
        align-items: flex-start;
        min-width: 0;
        gap: 4px;

        > :not(.help-block):not(.el-form-item__error) {
          margin-inline-start: 0;
        }
      }
    }
  }

  // One wrapped value switches every ordinary field in the same card. Keep
  // each control's configured width and put its description below the value.
  .settings-card--top-labels,
  .settings-card[data-field-layout='stacked'],
  .settings-form-card:not(.settings-card--inline-labels) {
    .el-form-item:not(.settings-row--wide, .settings-row--radio, .settings-row--inline-checkbox) {
      .el-form-item__label {
        flex-basis: 100%;
        justify-content: flex-start;
        text-align: start;
      }

      .el-form-item__content > .el-radio-group {
        justify-content: flex-start;
      }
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
    border-radius: var(--list-corner-radius, 4px);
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

  .el-input__wrapper,
  .el-select,
  .el-select__wrapper,
  .el-textarea__inner,
  .el-date-editor {
    border-radius: var(--list-corner-radius, 4px);
  }

  .el-input-group--append > .el-input__wrapper {
    border-start-end-radius: 0;
    border-end-end-radius: 0;
  }

  .el-input-group__append {
    border-start-end-radius: var(--list-corner-radius, 4px);
    border-end-end-radius: var(--list-corner-radius, 4px);
  }

  .el-input-group--prepend > .el-input__wrapper {
    border-start-start-radius: 0;
    border-end-start-radius: 0;
  }

  .el-input-group__prepend {
    border-start-start-radius: var(--list-corner-radius, 4px);
    border-end-start-radius: var(--list-corner-radius, 4px);
  }

  // Avoid stacking Element Plus's error inset shadow over our single border.
  .el-form-item.is-error .el-input__wrapper {
    border-width: 1px;
    box-shadow: none;
  }
}

.settings-data-form--standard {
  --settings-standard-control-width: var(--settings-control-width);
  --settings-field-content-min-width: 320px;

  :deep(.form-fields.el-form) {
    .settings-card--top-labels {
      // Headings, labels, controls and actions share the content's left edge.
      > .settings-card__body,
      > .settings-card__footer {
        --settings-standard-field-indent: 0px;
      }

      .el-form-item__content > .help-block {
        // Reserve the whole row for help, but wrap its text at the input's right edge.
        box-sizing: border-box;
        padding-inline-end: max(0px, calc(100% - var(--settings-control-width)));
      }

      .el-form-item,
      .settings-auto-save-error {
        margin-inline-start: var(--settings-standard-field-indent);
      }

      .settings-form-section__fields {
        .el-form-item,
        .settings-auto-save-error {
          margin-inline-start: 0;
        }
      }
    }

    .el-form-item__content > .settings-input {
      width: min(100%, var(--settings-control-width)) !important;
    }

    .el-form-item__content > .settings-password-input {
      width: 100%;
      max-width: 100%;
    }

    .settings-password-input__editor > .settings-input {
      flex: none;
      width: min(100%, var(--settings-control-width));
    }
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
