<template>
  <div>
    <el-alert :closable="false" :title="$t('OpsRunOptions.RunWithOptionsHelp')" type="info" />
    <AutoDataForm
      ref="options"
      class="run-options-form"
      url="/api/v1/ops/job-executions/"
      :remote-fields-meta="{}"
      :fields="fields"
      :fields-meta="fieldsMeta"
      :form="form"
      :has-buttons="false"
      @submit="onSubmit"
    />
  </div>
</template>

<script>
import AutoDataForm from '@/components/Form/AutoDataForm/index.vue'
import { runOptionOverrides, unpackRunOptions } from '@/utils/jms/runOptions'
import { RUN_OPTION_FIELD_NAMES, runOptionFieldsMeta } from '@/views/ops/Job/runOptionFields'
import { groupLimitExamples, groupNames } from '@/utils/jms/targets'

export default {
  name: 'JobRunOptionsForm',
  components: { AutoDataForm },
  props: {
    preview: { type: Object, required: true }
  },
  emits: ['submit'],
  data() {
    const form = unpackRunOptions(this.preview.run_options)
    const advanced = ['run_tags', 'run_skip_tags', 'run_forks', 'run_verbosity']
    return {
      fields: [
        ['', RUN_OPTION_FIELD_NAMES.filter((name) => !advanced.includes(name))],
        [
          this.$t('Advanced'),
          advanced,
          {
            collapsed: !(
              form.run_tags.length ||
              form.run_skip_tags.length ||
              form.run_forks ||
              form.run_verbosity
            )
          }
        ]
      ],
      fieldsMeta: runOptionFieldsMeta(this.$t, () => this.preview.job_type),
      form
    }
  },
  mounted() {
    this.hintGroups()
  },
  methods: {
    submit() {
      return this.$refs.options.dataForm?.submitForm('form')
    },
    hintGroups() {
      const names = groupNames(this.preview)
      if (!names.length) return
      const meta = this.fieldsMeta.run_limit
      meta.helpText = `${this.$t('OpsRunOptions.LimitHelp')} ${this.$t(
        'OpsInventory.LimitGroupsHint',
        {
          groups: groupLimitExamples(names, 8)
        }
      )}`
      meta.el = { ...meta.el, placeholder: groupLimitExamples(names, 2) }
    },
    onSubmit(values) {
      this.$emit(
        'submit',
        runOptionOverrides(values, this.preview.run_options, this.preview.job_type)
      )
    }
  }
}
</script>

<style lang="scss" scoped>
.run-options-form {
  margin-top: 16px;
}
</style>
