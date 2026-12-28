<template>
  <GenericCreateUpdateForm
    v-if="embedded"
    v-bind="$data"
    submit-method="post"
    :get-url="() => url"
    :need-get-object-detail="false"
    :has-save-continue="false"
    :on-perform-success="createdInventory"
  />
  <GenericCreateUpdatePage v-else v-bind="$data" />
</template>

<script>
import { GenericCreateUpdateForm, GenericCreateUpdatePage } from '@/layout/components'
import { Required } from '@/components/Form/DataForm/rules'
import {
  definitionErrors,
  emptyDefinition,
  normalizeDefinition,
  INVENTORIES_URL,
  definitionSummary
} from '@/utils/jms/targets'
import BindingSelect from '@/views/ops/Binding/BindingSelect.vue'
import { variableReferences, writeVariableReferences } from '@/utils/jms/credentials'
import DefinitionWithPreview from './components/DefinitionWithPreview.vue'

// Saving changes the draft; the detail page publishes it (new inventories publish v1).
export default {
  components: {
    GenericCreateUpdatePage,
    GenericCreateUpdateForm
  },
  props: { embedded: Boolean },
  emits: ['created'],
  methods: {
    createdInventory(inventory) {
      this.$emit('created', inventory)
    }
  },
  data() {
    const bindings = { collapsed: true }
    const other = { collapsed: true }
    return {
      url: INVENTORIES_URL,
      existing: false,
      fields: [
        [this.$t('Basic'), ['name', 'default_account']],
        [this.$t('OpsInventory.ExecutionTargets'), ['definition']],
        [this.$t('OpsVariableSet.Reference'), ['references'], bindings],
        [this.$t('Other'), ['comment'], other]
      ],
      initial: {
        default_account: '',
        definition: { ...emptyDefinition(), default_account: '' },
        references: []
      },
      fieldsMeta: {
        name: {
          rules: [Required]
        },
        default_account: {
          type: 'input',
          label: this.$t('OpsInventory.DefaultAccount'),
          el: { maxlength: 128, placeholder: this.$t('Username') },
          helpText: this.$t('OpsInventory.AccountHint')
        },
        references: {
          component: BindingSelect,
          label: this.$t('OpsVariableSet.Variables'),
          helpText: this.$t('OpsInventory.SetsHelp')
        },
        definition: {
          component: DefinitionWithPreview,
          label: '',
          // Align the whole editor with the name and account inputs.
          attrs: { labelWidth: 'var(--form-dependent-start)' },
          // Errors of groups and vars are shown beside them.
          passServerErrors: true,
          el: { refs: {} },
          rules: [
            {
              validator: (rule, value, callback) => {
                const errors = definitionErrors(value)
                if (errors.ranges || errors.default_account) {
                  return callback(new Error(this.$t('OpsInventory.InvalidRange')))
                }
                if (Object.keys(errors).length) {
                  return callback(new Error(this.$t('OpsInventory.FixTargets')))
                }
                const { assets, nodes, selectors } = definitionSummary(value)
                if (!assets && !nodes && !selectors) {
                  return callback(new Error(this.$t('OpsInventory.NoTargets')))
                }
                // Existing inventories can still supply targets to jobs with their own account.
                const { default_account, ranges } = normalizeDefinition(value)
                if (!this.existing && !default_account && !ranges?.some((row) => row.account)) {
                  return callback(new Error(this.$t('UsernamePlaceholder')))
                }
                callback()
              },
              trigger: 'submit'
            }
          ]
        }
      },
      createSuccessNextRoute: { name: 'InventoryList' },
      updateSuccessNextRoute: { name: 'InventoryList' },
      afterGetFormValue: (value) => {
        // Names of what the definition references, for the pickers.
        bindings.collapsed = !(value.variable_sets?.length || value.credentials?.length)
        other.collapsed = !value.comment
        this.existing = Boolean(value.id)
        this.fieldsMeta.definition.el.refs = value.refs || {}
        return {
          ...value,
          references: variableReferences(value),
          default_account: value.definition?.default_account || '',
          definition: { default_account: '', ...normalizeDefinition(value.definition) }
        }
      },
      cleanFormValue(value) {
        const data = { ...value, definition: normalizeDefinition(value.definition) }
        data.definition.default_account = String(
          value.default_account ?? data.definition.default_account ?? ''
        ).trim()
        delete data.default_account
        writeVariableReferences(data)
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
