<template>
  <SettingsDialog
    :visible="visible"
    :title="title"
    :width="width"
    :close-on-click-modal="!dirty && !pending"
    :close-on-press-escape="!dirty && !pending"
    :before-close="beforeClose"
    destroy-on-close
    @update:visible="$emit('update:visible', $event)"
    @cancel="close"
  >
    <SettingsForm
      v-if="visible"
      ref="form"
      v-bind="formConfig"
      layout="custom"
      :can-submit="!disabled && formConfig.canSubmit !== false"
      :active="false"
      :show-save-bar="false"
      save-mode="manual"
      @form-ready="formReady = true"
      @submit-success="saved"
    />
    <template #footer>
      <el-button class="dialog-cancel-action" :disabled="pending" @click="close">{{
        $t('Cancel')
      }}</el-button>
      <el-button
        type="primary"
        :disabled="disabled || formConfig.canSubmit === false || !formReady || !dirty"
        :loading="pending"
        @click="$refs.form.submit()"
        >{{ $t('Confirm') }}</el-button
      >
    </template>
  </SettingsDialog>
</template>

<script>
import SettingsDialog from './SettingsDialog.vue'
import SettingsForm from './SettingsForm.vue'

// An independently saved configuration dialog over the same draft/PATCH flow.
export default {
  name: 'SettingsFormDialog',
  components: { SettingsDialog, SettingsForm },
  props: {
    visible: Boolean,
    disabled: Boolean,
    title: { type: String, default: '' },
    width: { type: String, default: '600px' },
    formConfig: { type: Object, required: true }
  },
  emits: ['update:visible', 'saved'],
  data() {
    return { formReady: false }
  },
  watch: {
    visible() {
      this.formReady = false
    }
  },
  computed: {
    pending() {
      return this.formReady && !!this.$refs.form?.isSubmitting
    },
    dirty() {
      return this.formReady && (this.$refs.form?.hasUnsavedChanges() || false)
    }
  },
  methods: {
    close() {
      if (!this.pending) this.$emit('update:visible', false)
    },
    beforeClose(done) {
      if (!this.pending) done()
    },
    saved(response) {
      this.$emit('saved', response)
      this.$emit('update:visible', false)
    }
  }
}
</script>
