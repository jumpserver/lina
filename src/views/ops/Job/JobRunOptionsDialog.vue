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
      :submit-btn-text="$t('NextStep')"
      @submit="onSubmit"
    />
  </Dialog>
</template>

<script>
import { rowRequest } from '@/utils/jms/opsWorkspace'
import Dialog from '@/components/Dialog'
import AutoDataForm from '@/components/Form/AutoDataForm/index.vue'
import { useVModel } from '@/utils/vue/useVModel'
import { runOptionOverrides, unpackRunOptions } from '@/utils/jms/runOptions'
import { RUN_OPTION_FIELD_NAMES, runOptionFieldsMeta } from '@/views/ops/Job/runOptionFields'
import { groupLimitExamples, groupNames, idOf, INVENTORIES_URL } from '@/utils/jms/targets'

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
    const form = unpackRunOptions(this.item.run_options)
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
      fieldsMeta: runOptionFieldsMeta(this.$t, () => this.item.type),
      form
    }
  },
  mounted() {
    this.hintGroups()
  },
  methods: {
    // The host limit takes `@group` too: name the groups of the job's targets.
    async hintGroups() {
      let names = groupNames(this.item.targets)
      const inventory = idOf(this.item.inventory)
      if (inventory) {
        try {
          const data = await this.$axios.get(`${INVENTORIES_URL}${inventory}/bindings/`, {
            ...rowRequest(this.item.workspace_id),
            params: { revision: this.item.inventory_revision || 'latest' },
            disableFlashErrorMsg: true
          })
          names = data.groups || []
        } catch {
          names = []
        }
      }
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
      this.$emit('submit', runOptionOverrides(values, this.item.run_options, this.item.type))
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
