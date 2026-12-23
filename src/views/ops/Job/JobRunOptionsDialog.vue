<template>
  <Dialog
    v-model:visible="iVisible"
    :show-cancel="false"
    :show-confirm="false"
    :title="$t('OpsRunOptions.RunWithOptions')"
    width="760px"
  >
    <el-alert :closable="false" :title="$t('OpsRunOptions.RunWithOptionsHelp')" type="info" />
    <AutoDataForm
      class="run-options-form"
      url="/api/v1/ops/job-executions/"
      :remote-fields-meta="{}"
      :fields="fields"
      :fields-meta="fieldsMeta"
      :form="form"
      :has-reset="false"
      :has-save-continue="false"
      :submit-btn-text="$t('Execute')"
      @submit="onSubmit"
    />
  </Dialog>
</template>

<script>
import Dialog from '@/components/Dialog'
import AutoDataForm from '@/components/Form/AutoDataForm/index.vue'
import { useVModel } from '@/utils/vue/useVModel'
import { packRunOptions, unpackRunOptions } from '@/utils/jms/runOptions'
import { RUN_OPTION_FIELD_NAMES, runOptionFieldsMeta } from '@/views/ops/Job/runOptionFields'

// Options of one run of a job, starting from the job's own run options.
export default {
  name: 'JobRunOptionsDialog',
  components: { AutoDataForm, Dialog },
  props: {
    visible: { type: Boolean, default: false },
    item: { type: Object, default: () => ({}) }
  },
  emits: ['update:visible', 'submit'],
  setup(props, { emit }) {
    return { iVisible: useVModel(props, emit, 'visible') }
  },
  data() {
    return {
      fields: [['', RUN_OPTION_FIELD_NAMES]],
      fieldsMeta: runOptionFieldsMeta(this.$t, () => this.item.type),
      form: unpackRunOptions(this.item.run_options)
    }
  },
  methods: {
    onSubmit(values) {
      // Every key is sent, so clearing an option here overrides the job default.
      const options = packRunOptions({ ...values }, this.item.type)
      const overrides = { check: false, diff: false, tags: [], skip_tags: [], limit: [] }
      overrides.forks = null
      overrides.verbosity = 0
      this.$emit('submit', { ...overrides, ...options })
      this.iVisible = false
    }
  }
}
</script>

<style lang="scss" scoped>
.run-options-form {
  margin-top: 16px;
}
</style>
