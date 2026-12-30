<template>
  <AutoDataForm
    v-bind="$data"
    ref="AutoDataForm"
    class="variable-set"
    :submit-btn-text="submitBtnText"
    :remote-fields-meta="metadata"
    :fields="fields"
    :fields-meta="fieldsMeta"
    @submit="confirm"
  />
</template>

<script>
import AutoDataForm from '@/components/Form/AutoDataForm/index.vue'
import { groupFields, runFieldMeta, typeOf } from '@/utils/jms/jobParameters'

export default {
  name: 'VariableSetForm',
  components: {
    AutoDataForm
  },
  props: {
    metadata: Object,
    formData: {
      type: Array,
      default: () => []
    },
    queryParam: {
      type: String,
      default: ''
    }
  },
  data() {
    return {
      submitBtnText: this.$t(this.metadata ? 'NextStep' : 'Confirm'),
      // 防止缓存form remoteMeta
      url: `/api/v1/ops/variables/form-data/?t=${new Date().getTime()}&` + this.queryParam,
      form: {},
      hasSaveContinue: false,
      method: 'get',
      hasReset: false
    }
  },
  emits: ['confirm'],
  computed: {
    // Parameters keep their definition order, grouped by their group label.
    fields() {
      return groupFields(this.formData)
    },
    fieldsMeta() {
      const t = (key) => this.$t(key)
      return Object.fromEntries(this.formData.map((item) => [item.var_name, runFieldMeta(item, t)]))
    }
  },
  methods: {
    submit() {
      return this.$refs.AutoDataForm.dataForm?.submitForm('form')
    },
    confirm(form) {
      const values = { ...form }
      // An empty secret keeps the stored default; the server never sends it back.
      for (const item of this.formData) {
        if (typeOf(item) === 'secret' && !values[item.var_name]) delete values[item.var_name]
      }
      this.$emit('confirm', values)
    },
    // Errors the server returned for the run, keyed by parameter name.
    setErrors(errors) {
      // The server names the parameter in its message; the input already shows the name.
      const labels = Object.fromEntries(this.formData.map((item) => [item.var_name, item.label]))
      const shown = Object.fromEntries(
        Object.entries(errors || {}).map(([name, message]) => {
          const prefix = labels[name] ? `${labels[name]}: ` : ''
          const text = String(message)
          return [name, prefix && text.startsWith(prefix) ? text.slice(prefix.length) : text]
        })
      )
      return this.$refs.AutoDataForm?.setErrors(shown) || []
    }
  }
}
</script>

<style lang="scss" scoped>
.variable-set {
  :deep(.el-form-item) {
    margin-bottom: 5px;

    .help-block {
      margin-bottom: 5px;
    }
  }

  :deep(.form-group-header) {
    .hr-line-dashed {
      margin: 5px 0;
    }

    h3 {
      margin-bottom: 10px;
    }
  }
}
</style>
