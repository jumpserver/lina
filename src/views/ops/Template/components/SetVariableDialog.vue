<template>
  <Dialog
    v-if="visible"
    :destroy-on-close="true"
    :show-cancel="!!preview"
    :show-confirm="!!preview"
    :disabled-status="!!preview && (busy || !ready)"
    :confirm-title="preview?.check ? 'OpsRunOptions.DryRun' : 'OpsRunOptions.ConfirmRun'"
    :title="preview ? $t('RunJob') + ' · ' + preview.name : $t('OpsJobParameters.Parameters')"
    :visible="visible"
    width="800px"
    @cancel="$emit('update:visible', false)"
    @confirm="$refs.form.submit()"
    @update:visible="$emit('update:visible', $event)"
  >
    <div v-if="preview" class="run-version">
      <span>{{ $t('Version') }}</span>
      <el-tag v-if="preview.versions.template" type="success" disable-transitions>
        {{ $t('OpsRevision.PublishedVersion', { version: 'v' + preview.versions.template }) }}
      </el-tag>
      <el-tag v-else-if="preview.draft" type="warning" disable-transitions>
        {{ $t('OpsRevision.Draft') }}
      </el-tag>
      <span v-else>—</span>
    </div>
    <VariableSetForm
      ref="form"
      :has-buttons="!preview"
      :form-data="formData"
      :query-param="queryParam"
      @form-ready="ready = true"
      @confirm="handleConfirm"
    />
  </Dialog>
</template>

<script>
import Dialog from '@/components/Dialog'
import VariableSetForm from '@/components/Apps/VariableSetForm'

export default {
  name: 'SetVariableDialog',
  components: {
    Dialog,
    VariableSetForm
  },
  props: {
    preview: { type: Object, default: null },
    busy: Boolean,
    visible: {
      type: Boolean,
      default: false
    },
    formData: {
      type: Array,
      default: () => []
    },
    queryParam: {
      type: String,
      default: ''
    }
  },
  emits: ['update:visible', 'submit'],
  data() {
    return { ready: false }
  },
  methods: {
    handleConfirm(variable) {
      this.$emit('submit', variable)
    },
    // Show the server's errors for the run parameters on their inputs.
    setErrors(errors) {
      return this.$refs.form?.setErrors(errors) || []
    }
  }
}
</script>

<style scoped>
.run-version {
  display: flex;
  align-items: center;
  gap: 18px;
  margin: 0 30px 15px 0;
  min-height: 30px;
}

.run-version > :first-child {
  flex: 0 0 18.2%;
  text-align: right;
}

@media (max-width: 768px) {
  .run-version {
    gap: 8px;
    margin-right: 0;
  }

  .run-version > :first-child {
    flex-basis: auto;
  }
}
</style>
