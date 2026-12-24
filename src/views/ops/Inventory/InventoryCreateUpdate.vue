<template>
  <GenericCreateUpdatePage v-bind="$data" />
</template>

<script>
import { GenericCreateUpdatePage } from '@/layout/components'
import { Required } from '@/components/Form/DataForm/rules'
import { definitionErrors, emptyDefinition, normalizeDefinition } from '@/utils/jms/targets'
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
        [this.$t('Other'), ['comment']]
      ],
      initial: {
        definition: emptyDefinition()
      },
      fieldsMeta: {
        name: {
          rules: [Required]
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
