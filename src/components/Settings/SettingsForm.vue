<template>
  <component
    :is="standardLayout && !hasFormPanel ? 'SettingsFormPanel' : 'div'"
    v-bind="
      standardLayout && !hasFormPanel
        ? { alignment: 'start', constrainSurface: true, maxWidth: 1000, controlWidth: 560 }
        : {}
    "
  >
    <SettingsDataForm
      v-if="!loading"
      v-bind="$attrs"
      ref="form"
      :standard-layout="standardLayout"
      :fields-meta="fieldsMeta"
      :form="form"
      :can-submit="canSubmit"
      :is-submitting="isSubmitting || isRefreshing"
      :save-fields="saveFields"
      :refresh-fields="refreshFields"
      :run-field-action="runFieldAction"
      :method="method"
      :url="iUrl"
      @after-remote-meta="handleAfterRemoteMeta"
      @form-ready="handleFormReady"
      @submit="handleSubmit"
    >
      <template v-for="(_, name) in $slots" :key="name" #[name]="scope">
        <slot :name="name" v-bind="scope || {}" />
      </template>
    </SettingsDataForm>
  </component>
</template>

<script>
import GenericCreateUpdateForm from '@/layout/components/GenericCreateUpdateForm/index.vue'
import SettingsDataForm from './SettingsDataForm.vue'
import SettingsFormPanel from './SettingsFormPanel.vue'
import { SETTINGS_FORM_LAYOUT_DEFAULT, SETTINGS_FORM_PANEL } from './context'

export default {
  name: 'SettingsForm',
  extends: GenericCreateUpdateForm,
  inheritAttrs: false,
  components: { SettingsDataForm, SettingsFormPanel },
  inject: {
    defaultFormLayout: { from: SETTINGS_FORM_LAYOUT_DEFAULT, default: 'custom' },
    hasFormPanel: { from: SETTINGS_FORM_PANEL, default: false }
  },
  emits: ['formReady'],
  props: {
    layout: {
      type: String,
      default: '',
      validator: (value) => ['', 'standard', 'custom'].includes(value)
    },
    submitMethod: { type: String, default: 'patch' },
    afterSave: { type: Function, default: null }
  },
  data() {
    return { isRefreshing: false }
  },
  computed: {
    standardLayout() {
      return (this.layout || this.defaultFormLayout) === 'standard'
    }
  },
  methods: {
    handleFormReady(value) {
      GenericCreateUpdateForm.methods.handleFormReady.call(this, value)
      this.$emit('formReady', value)
    },
    submit() {
      return this.$refs.form?.dataForm?.submitForm('form')
    },
    clearFieldErrors(names) {
      const form = this.$refs.form
      if (!form) return
      form.serverErrors = _.omit(form.serverErrors, names)
      form._getElFormInstance()?.clearValidate(names)
    },
    hasUnsavedChanges({ includeAutomatic = false } = {}) {
      const form = this.$refs.form
      return includeAutomatic
        ? Boolean(form?.changedFieldNames.length)
        : Boolean(form?.hasUnsavedChanges)
    },
    getValues() {
      return this.$refs.form?.dataForm?.getFormValue() || {}
    },
    async waitForSavedField(name) {
      const form = this.$refs.form
      if (!form || !Object.hasOwn(form.savedValues || {}, name)) return false
      // Blurring an input and clicking a dependent switch can happen in the
      // same event loop turn. Let the queued blur save start before awaiting it.
      if (form.autoSaveTimer !== null) await new Promise((resolve) => setTimeout(resolve, 0))
      await form.waitForAutoSave()
      return this.$refs.form === form && !form.changedFieldNames.includes(name)
    },
    async runFieldAction({ fields, perform, replaceDraft = false, notify = true }) {
      if (!this.canSubmit) throw new Error(this.$t('NoPermission'))
      if (this.isSubmitting || this.isRefreshing) throw new Error(this.$t('Processing'))
      const form = this.$refs.form
      if (!form || form.savedValues === null) throw new Error(this.$t('Loading'))
      if (
        !Array.isArray(fields) ||
        !fields.length ||
        typeof perform !== 'function' ||
        fields.some(
          (name) =>
            !Object.hasOwn(form.savedValues, name) || form.fieldsMeta[name]?.persist === false
        )
      ) {
        throw new Error(this.$t('SetFailed'))
      }
      const baseline = _.cloneDeep(form.savedValues)
      // An explicit restore also replaces invalid or unsaved input, but never
      // edits made after the restore started. Other commands preserve drafts.
      const snapshot = replaceDraft ? _.cloneDeep(this.getValues()) : baseline
      this.isSubmitting = true
      try {
        // Independent commands (such as clearing a stored certificate) must not
        // pass through the ordinary draft cleaner or submit unrelated edits.
        const response = await perform(_.cloneDeep(baseline))
        if (
          !response ||
          typeof response !== 'object' ||
          Array.isArray(response) ||
          fields.some((name) => !Object.hasOwn(response, name))
        ) {
          throw new Error(this.$t('SetFailed'))
        }
        const confirmed = Object.fromEntries(fields.map((name) => [name, response[name]]))
        if (this.$refs.form === form) {
          form.acceptSavedValues(confirmed, confirmed, snapshot)
          await this.$nextTick()
          this.initialRenderedFormValue = _.cloneDeep(form.savedValues)
        }
        if (notify) this.$message.success(this.$t(this.updateSuccessMsg))
        this.$emit('submitSuccess', confirmed)
        await this.afterSave?.(confirmed, confirmed, this)
        return confirmed
      } finally {
        this.isSubmitting = false
        this.$emit('performFinished')
      }
    },
    async refreshFields(names, { preserveDrafts = false } = {}) {
      if (this.isSubmitting || this.isRefreshing) throw new Error(this.$t('Processing'))
      const form = this.$refs.form
      if (!form || form.savedValues === null) throw new Error(this.$t('Loading'))
      if (
        !Array.isArray(names) ||
        names.some(
          (name) =>
            typeof name !== 'string' ||
            !Object.hasOwn(form.savedValues, name) ||
            form.fieldsMeta[name]?.persist === false
        )
      ) {
        throw new Error(this.$t('SetFailed'))
      }
      const requested = [...new Set(names)]
      if (!requested.length) return {}
      const current = preserveDrafts ? form.savedValues : form.dataForm.getFormValue()
      const submittedDraft = _.cloneDeep(
        Object.fromEntries(requested.map((name) => [name, current[name]]))
      )
      this.isRefreshing = true
      try {
        // The request client returns the settings object, not an Axios envelope.
        const response = this.afterGetFormValue(await this.$axios.get(this.iUrl))
        if (
          !response ||
          typeof response !== 'object' ||
          Array.isArray(response) ||
          requested.some((name) => !Object.hasOwn(response, name))
        ) {
          throw new Error(this.$t('SetFailed'))
        }
        if (this.$refs.form !== form) throw new Error(this.$t('Loading'))
        const confirmed = Object.fromEntries(requested.map((name) => [name, response[name]]))
        form.acceptSavedValues(response, confirmed, submittedDraft)
        await this.$nextTick()
        this.initialRenderedFormValue = _.cloneDeep(form.savedValues)
        return _.cloneDeep(
          Object.fromEntries(requested.map((name) => [name, form.savedValues[name]]))
        )
      } finally {
        this.isRefreshing = false
      }
    },
    async saveFields(values) {
      if (!this.canSubmit) throw new Error(this.$t('NoPermission'))
      if (this.isSubmitting || this.isRefreshing) throw new Error(this.$t('Processing'))
      const form = this.$refs.form
      if (!form || form.savedValues === null) throw new Error(this.$t('Loading'))

      // A dialog commits against saved settings, independently of other drafts.
      const cleaned = this.cleanFormValue({
        ..._.cloneDeep(form.savedValues),
        ..._.cloneDeep(values)
      })
      const submitted = _.cloneDeep(
        Object.fromEntries(
          Object.keys(values)
            .filter(
              (name) => Object.hasOwn(cleaned, name) && form.fieldsMeta[name]?.persist !== false
            )
            .map((name) => [name, cleaned[name]])
        )
      )
      const current = form.dataForm.getFormValue()
      const submittedDraft = _.cloneDeep(
        Object.fromEntries(Object.keys(submitted).map((name) => [name, current[name]]))
      )
      const changes = form.getChangedValues(submitted)
      const unchanged = Object.fromEntries(
        Object.entries(submitted).filter(([name]) => !Object.hasOwn(changes, name))
      )
      if (Object.keys(unchanged).length) {
        form.acceptSavedValues(form.savedValues, unchanged, submittedDraft)
      }
      if (!Object.keys(changes).length) return

      // Let the editor present failures without writing its draft into the page.
      return this.persistChanges(changes, submittedDraft)
    },
    async handleSubmit(values) {
      if (this.isSubmitting || this.isRefreshing || !this.canSubmit) return
      const form = this.$refs.form
      const draftChanges = form.getChangedValues(values)
      if (!Object.keys(draftChanges).length) return

      // Preserve the existing cleaner's full-form contract, then send only changes.
      const cleaned = this.cleanFormValue(_.cloneDeep(values))
      const changes = form.getChangedValues(cleaned)
      // A cleaner may turn an edit back into its saved value (for example trim).
      // Reconcile only those fields so a no-op save cannot leave a trapped draft.
      const unchanged = Object.fromEntries(
        Object.keys(draftChanges)
          .filter((name) => Object.hasOwn(cleaned, name) && !Object.hasOwn(changes, name))
          .map((name) => [name, cleaned[name]])
      )
      if (Object.keys(unchanged).length) {
        form.acceptSavedValues(form.savedValues, unchanged, draftChanges)
      }
      if (!Object.keys(changes).length) return
      const submittedDraft = _.cloneDeep(
        Object.fromEntries(Object.keys(changes).map((name) => [name, values[name]]))
      )
      try {
        await this.persistChanges(changes, submittedDraft)
      } catch (error) {
        this.onPerformError(error, this.method, this)
      }
    },
    async persistChanges(changes, submittedDraft) {
      if (this.isSubmitting || this.isRefreshing) throw new Error(this.$t('Processing'))
      this.isSubmitting = true
      try {
        const payload = this.encryptFields(_.cloneDeep(changes))
        const response = await this.performSubmit(payload)
        const form = this.$refs.form
        if (form) {
          form.acceptSavedValues(response || {}, changes, submittedDraft)
          await this.$nextTick()
          this.initialRenderedFormValue = _.cloneDeep(form.savedValues)
        }
        this.$message.success(this.$t(this.updateSuccessMsg))
        this.$emit('submitSuccess', response)
        // Page-specific side effects cannot replace the shared baseline update.
        await this.afterSave?.(response, changes, this)
        return response
      } finally {
        this.isSubmitting = false
        this.$emit('performFinished')
      }
    }
  }
}
</script>
