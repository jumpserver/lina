<template>
  <div v-loading="loading">
    <SettingsDataForm
      v-if="!loading"
      v-bind="$attrs"
      ref="form"
      :fields-meta="fieldsMeta"
      :form="form"
      :can-submit="canSubmit"
      :is-submitting="isSubmitting"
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
  </div>
</template>

<script>
import GenericCreateUpdateForm from '@/layout/components/GenericCreateUpdateForm/index.vue'
import SettingsDataForm from './SettingsDataForm.vue'

export default {
  name: 'SettingsForm',
  extends: GenericCreateUpdateForm,
  inheritAttrs: false,
  components: { SettingsDataForm },
  props: {
    submitMethod: { type: String, default: 'patch' },
    afterSave: { type: Function, default: null }
  },
  methods: {
    hasUnsavedChanges() {
      return this.$refs.form?.hasUnsavedChanges || false
    },
    async handleSubmit(values) {
      if (this.isSubmitting || !this.canSubmit) return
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
      this.isSubmitting = true
      try {
        const payload = this.encryptFields(_.cloneDeep(changes))
        const response = await this.performSubmit(payload)
        form.acceptSavedValues(response || {}, changes, submittedDraft)
        await this.$nextTick()
        this.initialRenderedFormValue = _.cloneDeep(form.savedValues)
        this.$message.success(this.$t(this.updateSuccessMsg))
        this.$emit('submitSuccess', response)
        // Page-specific side effects cannot replace the shared baseline update.
        await this.afterSave?.(response, changes, this)
      } catch (error) {
        this.onPerformError(error, this.method, this)
      } finally {
        this.isSubmitting = false
        this.$emit('performFinished')
      }
    }
  }
}
</script>
