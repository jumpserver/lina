<template>
  <GenericCreateUpdatePage v-if="ready" v-bind="$data" />
</template>

<script>
import { GenericCreateUpdatePage } from '@/layout/components'
import { Required } from '@/components/Form/DataForm/rules'
import {
  credentialFieldNames,
  credentialFields,
  credentialInputErrors,
  credentialInputsPayload,
  findKind,
  injectorRowErrors,
  injectorRows,
  KINDS_URL,
  NAME_RE
} from '@/utils/jms/credentials'
import CredentialInputs from './CredentialInputs.vue'
import InjectorEditor from './InjectorEditor.vue'

export default {
  components: {
    GenericCreateUpdatePage
  },
  props: {
    initialType: { type: String, default: '' },
    groups: { type: Array, default: () => [] }
  },
  data() {
    return {
      ready: false,
      kinds: [],
      // Fields the edited credential has stored.
      inputsSet: [],
      creating: true,
      url: '/api/v1/ops/credentials/',
      fields: [
        [this.$t('Basic'), ['name', 'kind', 'group']],
        [this.$t('OpsCredential.Inputs'), ['inputs']],
        [this.$t('OpsCredential.Injectors'), ['injectors']],
        [this.$t('Other'), ['comment']]
      ],
      initial: {
        kind: '',
        inputs: {},
        injectors: {}
      },
      fieldsMeta: {
        group: {
          label: this.$t('OpsJobParameters.Group'),
          type: 'select',
          options: this.groups.map((value) => ({ value, label: value })),
          el: { filterable: true, allowCreate: true, defaultFirstOption: true, clearable: true }
        },
        name: {
          rules: [Required]
        },
        kind: {
          type: 'select',
          label: this.$t('Type'),
          rules: [Required],
          options: [],
          el: { disabled: false },
          on: {
            change: ([value], updateForm) => {
              const kind = this.setKind(value)
              // A new kind starts from its fields' defaults and its default injectors.
              updateForm({ inputs: {}, injectors: this.defaultInjectors(kind) })
            }
          }
        },
        inputs: {
          component: CredentialInputs,
          label: this.$t('OpsCredential.Inputs'),
          // Errors of single fields are shown beside them.
          passServerErrors: true,
          el: { kind: null, set: [], creating: true },
          on: {
            change: ([value]) => this.updateFieldOptions(value)
          },
          rules: [
            {
              validator: (rule, value, callback) => {
                const errors = credentialInputErrors(this.currentKind, value, {
                  set: this.inputsSet,
                  creating: this.creating
                })
                const code = Object.values(errors)[0]
                callback(code ? new Error(this.$t(`OpsCredential.Errors.${code}`)) : undefined)
              },
              trigger: 'change'
            }
          ]
        },
        injectors: {
          component: InjectorEditor,
          label: this.$t('OpsCredential.Injectors'),
          helpText: this.$t('OpsCredential.InjectorsHelp'),
          hidden: () => this.currentKind && !this.currentKind.user_injectors,
          el: { fields: [], hiddenWords: [] },
          rules: [
            {
              validator: (rule, value, callback) => {
                const names = this.fieldsMeta.injectors.el.fields.map((field) => field.name)
                const invalid =
                  value?.__invalid ||
                  Object.keys(injectorRowErrors(injectorRows(value), names)).length
                callback(invalid ? new Error(this.$t('OpsCredential.FixInjectors')) : undefined)
              },
              trigger: 'change'
            }
          ]
        }
      },
      createSuccessNextRoute: { name: 'CredentialList' },
      updateSuccessNextRoute: { name: 'CredentialList' },
      afterGetFormValue: (value) => {
        const kind = value.kind?.value ?? value.kind
        if (value.id) {
          this.creating = false
          this.inputsSet = value.inputs_set || []
          this.fieldsMeta.kind.el.disabled = true
          this.fieldsMeta.inputs.el.creating = false
        }
        this.setKind(kind)
        const inputs = { ...(value.inputs || {}) }
        this.updateFieldOptions(inputs)
        return { ...value, kind, inputs, injectors: value.injectors || {} }
      },
      cleanFormValue: (data) => {
        const kind = this.currentKind
        const values = data.inputs || {}
        const names = [...this.inputsSet, ...Object.keys(values)].filter(
          (name, index, list) => NAME_RE.test(name) && list.indexOf(name) === index
        )
        const fields = credentialFields(kind, kind?.user_fields ? names : [])
        const payload = credentialInputsPayload(fields, values, {
          set: this.inputsSet,
          creating: this.creating
        })
        const result = { ...data, group: data.group || '', ...payload }
        delete result.inputs_set
        delete result.used_by
        if (!kind?.user_injectors) delete result.injectors
        return result
      }
    }
  },
  computed: {
    currentKind() {
      return this.fieldsMeta.inputs.el.kind
    }
  },
  async mounted() {
    this.kinds = (await this.$axios.get(KINDS_URL)) || []
    this.fieldsMeta.kind.options = this.kinds.map((kind) => ({
      label: kind.label,
      value: kind.value
    }))
    const first = findKind(this.kinds, this.initialType) || this.kinds[0]
    if (this.initialType) this.fieldsMeta.kind.el.disabled = true
    if (first) {
      this.initial.kind = first.value
      this.initial.injectors = this.defaultInjectors(first)
      this.setKind(first.value)
    }
    this.ready = true
  },
  methods: {
    setKind(value) {
      const kind = findKind(this.kinds, value)
      this.fieldsMeta.inputs.el.kind = kind
      this.fieldsMeta.inputs.el.set = this.inputsSet
      this.fieldsMeta.injectors.el.hiddenWords = kind?.playbook_hidden_words || []
      this.updateFieldOptions({})
      return kind
    },
    defaultInjectors(kind) {
      return JSON.parse(JSON.stringify(kind?.injectors || {}))
    },
    // The fields injectors can use follow the fields of generic credentials.
    updateFieldOptions(values) {
      const kind = this.currentKind
      const labels = Object.fromEntries(
        (kind?.fields || []).map((field) => [field.name, field.label])
      )
      this.fieldsMeta.injectors.el.fields = credentialFieldNames(kind, values, this.inputsSet).map(
        (name) => ({ name, label: labels[name] || name })
      )
    }
  }
}
</script>
