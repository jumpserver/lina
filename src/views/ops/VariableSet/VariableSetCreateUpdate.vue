<template>
  <GenericCreateUpdatePage v-bind="$data" />
</template>

<script>
import { GenericCreateUpdatePage } from '@/layout/components'
import { Required } from '@/components/Form/DataForm/rules'
import {
  serializeVariables,
  variableRowErrors,
  variableType,
  varNameError
} from '@/utils/jms/credentials'
import VariablesEditor from './VariablesEditor.vue'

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
      kind: this.initialType || 'text',
      url: '/api/v1/ops/variable-sets/',
      fields: [
        [this.$t('Basic'), ['name', 'group', 'entry', 'variables']],
        [this.$t('Other'), ['comment']]
      ],
      initial: {
        entry: '',
        variables: []
      },
      fieldsMeta: {
        group: {
          label: this.$t('OpsJobParameters.Group'),
          type: 'select',
          options: this.groups.map((value) => ({ value, label: value })),
          el: { filterable: true, allowCreate: true, defaultFirstOption: true, clearable: true }
        },
        name: {
          helpTip: this.$t('OpsJobParameters.ReferenceHelp', {
            short: '{{ region }}',
            full: '{{ jms_region }}'
          }),
          rules: [
            Required,
            {
              validator: (rule, name, done) => {
                const error = this.kind === 'bundle' ? '' : varNameError(name)
                done(error ? new Error(this.$t('OpsCredential.Errors.' + error)) : undefined)
              }
            }
          ]
        },
        entry: {
          type: 'input',
          label: this.$t('OpsVariableSet.Value'),
          hidden: () => this.kind === 'bundle',
          el: { type: 'text', autocomplete: 'off' },
          rules: []
        },
        variables: {
          component: VariablesEditor,
          hidden: () => this.kind !== 'bundle',
          label: this.$t('OpsVariableSet.Variables'),
          // Show the localized help below the editor, without the API hint beside the label.
          helpTextAsTip: false,
          helpText: this.$t('OpsVariableSet.VariablesHelp'),
          // Errors of single variables are shown beside them.
          passServerErrors: true,
          rules: [
            {
              validator: (rule, value, callback) => {
                const errors = variableRowErrors(value)
                callback(
                  Object.keys(errors).length
                    ? new Error(this.$t('OpsVariableSet.FixVariables'))
                    : undefined
                )
              },
              trigger: 'change'
            }
          ]
        }
      },
      createSuccessNextRoute: { name: 'VariableSetList' },
      updateSuccessNextRoute: { name: 'VariableSetList' },
      // Secrets the set has keep their value when left empty.
      afterGetFormValue: (value) => {
        if (value.id) this.kind = variableType(value)
        if (this.kind !== 'bundle') {
          const field = this.fieldsMeta.entry
          if (this.kind === 'secret') {
            field.el = {
              type: 'password',
              autocomplete: 'new-password',
              showPassword: true,
              placeholder: value.id ? this.$t('OpsCredential.KeepPlaceholder') : ''
            }
            if (value.id) this.fieldsMeta.name.el = { disabled: true }
            else field.rules = [Required]
          }
          return { ...value, entry: value.variables?.[0]?.value || '' }
        }
        const variables = (value.variables || []).map((item) =>
          item.secret ? { ...item, stored: true } : item
        )
        return { ...value, variables }
      },
      cleanFormValue: ({ entry, ...data }) => {
        const rows =
          this.kind === 'bundle'
            ? data.variables
            : [{ name: data.name, value: entry, secret: this.kind === 'secret' }]
        return {
          ...data,
          name: data.name.trim(),
          group: data.group || '',
          variables: serializeVariables(rows)
        }
      }
    }
  }
}
</script>
