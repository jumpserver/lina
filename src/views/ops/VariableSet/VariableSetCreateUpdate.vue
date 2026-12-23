<template>
  <GenericCreateUpdatePage v-bind="$data" />
</template>

<script>
import { GenericCreateUpdatePage } from '@/layout/components'
import { Required } from '@/components/Form/DataForm/rules'
import { serializeVariables, variableRowErrors } from '@/utils/jms/credentials'
import VariablesEditor from './VariablesEditor.vue'

export default {
  components: {
    GenericCreateUpdatePage
  },
  data() {
    return {
      url: '/api/v1/ops/variable-sets/',
      fields: [
        [this.$t('Basic'), ['name', 'variables']],
        [this.$t('Other'), ['comment']]
      ],
      initial: {
        variables: []
      },
      fieldsMeta: {
        name: {
          rules: [Required]
        },
        variables: {
          component: VariablesEditor,
          label: this.$t('OpsVariableSet.Variables'),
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
      afterGetFormValue(value) {
        const variables = (value.variables || []).map((item) =>
          item.secret ? { ...item, stored: true } : item
        )
        return { ...value, variables }
      },
      cleanFormValue(value) {
        return { ...value, variables: serializeVariables(value.variables) }
      }
    }
  }
}
</script>
