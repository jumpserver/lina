<template>
  <GenericCreateUpdatePage v-bind="$data" />
</template>

<script>
import { GenericCreateUpdatePage } from '@/layout/components'
import { Required } from '@/components/Form/DataForm/rules'
import { definitionErrors, emptyDefinition, normalizeDefinition } from '@/utils/jms/targets'
import BindingSelect from '@/views/ops/Binding/BindingSelect.vue'
import { bindingIds } from '@/utils/jms/credentials'
import DefinitionWithPreview from './components/DefinitionWithPreview.vue'

// Saving changes the draft; the detail page publishes it (new inventories publish v1).
export default {
  components: {
    GenericCreateUpdatePage
  },
  data() {
    return {
      url: '/api/v1/ops/inventories/',
      fields: [
        [this.$t('Basic'), ['name']],
        [this.$t('OpsInventory.Targets'), ['definition']],
        [this.$t('OpsCredential.Bindings'), ['variable_sets', 'credentials']],
        [this.$t('Other'), ['comment']]
      ],
      initial: {
        definition: emptyDefinition(),
        variable_sets: [],
        credentials: []
      },
      fieldsMeta: {
        name: {
          rules: [Required]
        },
        variable_sets: {
          component: BindingSelect,
          label: this.$t('OpsVariableSet.Title'),
          helpText: this.$t('OpsInventory.SetsHelp'),
          el: { url: '/api/v1/ops/variable-sets/', ordered: true }
        },
        credentials: {
          component: BindingSelect,
          label: this.$t('OpsCredential.Title'),
          helpText: this.$t('OpsInventory.CredentialsHelp'),
          el: { url: '/api/v1/ops/credentials/' }
        },
        definition: {
          component: DefinitionWithPreview,
          label: '',
          // Errors of groups and vars are shown beside them.
          passServerErrors: true,
          el: { refs: {} },
          rules: [
            {
              validator: (rule, value, callback) => {
                const errors = definitionErrors(value)
                callback(
                  Object.keys(errors).length
                    ? new Error(
                        errors.ranges
                          ? this.$t('OpsInventory.InvalidRange')
                          : this.$t('OpsInventory.FixTargets')
                      )
                    : undefined
                )
              },
              trigger: 'change'
            }
          ]
        }
      },
      createSuccessNextRoute: { name: 'InventoryList' },
      updateSuccessNextRoute: { name: 'InventoryList' },
      afterGetFormValue: (value) => {
        // Names of what the definition references, for the pickers.
        this.fieldsMeta.definition.el.refs = value.refs || {}
        return { ...value, definition: normalizeDefinition(value.definition) }
      },
      cleanFormValue(value) {
        const data = { ...value, definition: normalizeDefinition(value.definition) }
        data.variable_sets = bindingIds(value.variable_sets)
        data.credentials = bindingIds(value.credentials)
        for (const key of [
          'refs',
          'summary',
          'used_by',
          'latest_revision',
          'has_unpublished_changes'
        ]) {
          delete data[key]
        }
        return data
      }
    }
  }
}
</script>
