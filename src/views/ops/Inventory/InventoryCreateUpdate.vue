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
import { h, useId } from 'vue'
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
import InventoryTargetLink from './components/InventoryTargetLink.vue'
import TargetsEditor from './components/TargetsEditor.vue'

// Never send a copy of the targets from an open settings form back to the draft.
function inventoryVariables(value) {
  const { vars, groups } = normalizeDefinition(value)
  return { vars, groups: groups.map(({ name, vars }) => ({ name, vars })) }
}

export default {
  components: {
    GenericCreateUpdatePage,
    GenericCreateUpdateForm
  },
  props: { embedded: Boolean },
  emits: ['created'],
  setup() {
    return { variablesId: 'inventory-vars-' + useId() }
  },
  methods: {
    createdInventory(inventory) {
      this.$emit('created', inventory)
    }
  },
  data() {
    const action = this.$context?.getScope('overlay')?.action
    const editing =
      !this.embedded && (action ? action === 'update' : this.$route?.name === 'InventoryUpdate')
    const variables = {
      label: this.$t('OpsInventory.EnvironmentCredentials'),
      helpText: this.$t('OpsInventory.GlobalVarsHelp')
    }
    return {
      url: editing ? INVENTORIES_URL : INVENTORIES_URL + '?static=true',
      fields: [
        [this.$t('Basic'), ['name']],
        [this.$t('OpsInventory.ExecutionTargets'), [editing ? 'target_link' : 'definition']],
        [
          this.$t('OpsInventory.VariableSettings'),
          ['references', editing ? 'definition' : 'target_variables']
        ],
        [this.$t('Other'), ['comment']]
      ],
      initial: {
        definition: emptyDefinition(),
        references: []
      },
      fieldsMeta: {
        name: {
          rules: [Required]
        },
        target_link: {
          component: InventoryTargetLink,
          label: '',
          attrs: { labelWidth: 'var(--form-dependent-start)' }
        },
        references: {
          component: BindingSelect,
          label: this.$t('OpsVariableSet.Reference'),
          helpText: this.$t('OpsInventory.SetsHelp')
        },
        // Variables share the definition's state and validation while the form owns the section.
        target_variables: {
          component: {
            inheritAttrs: false,
            render: () => h('div', { id: this.variablesId, style: { width: '100%' } })
          },
          ...variables
        },
        definition: {
          component: TargetsEditor,
          ...(editing ? variables : { label: this.$t('Assets') }),
          // Errors of groups and vars are shown beside them.
          passServerErrors: true,
          el: editing
            ? { inventory: true, variablesOnly: true }
            : {
                refs: {},
                inventory: true,
                inventoryDialog: true,
                variablesTarget: '#' + this.variablesId
              },
          rules: [
            {
              validator: (rule, value, callback) => {
                const errors = definitionErrors(value)
                if (editing) {
                  return callback(
                    Object.keys(errors).length
                      ? new Error(this.$t('OpsVariableSet.FixVariables'))
                      : undefined
                  )
                }
                if (errors.ranges || errors.default_account) {
                  return callback(new Error(this.$t('OpsInventory.InvalidRange')))
                }
                if (Object.keys(errors).length) {
                  return callback(new Error(this.$t('OpsInventory.FixTargets')))
                }
                const { assets } = definitionSummary(value)
                if (!assets) {
                  return callback(new Error(this.$t('OpsInventory.NoTargets')))
                }
                const assigned = new Set(
                  (value.ranges || [])
                    .filter((row) => row.kind === 'assets' && row.account?.trim())
                    .flatMap((row) => row.ids)
                )
                if (assigned.size !== assets) {
                  return callback(new Error(this.$t('OpsInventory.MissingExecutionAccount')))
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
        if (editing) {
          return {
            name: value.name,
            target_link: value.id,
            comment: value.comment,
            references: variableReferences(value),
            definition: inventoryVariables(value.definition)
          }
        }
        // Names of what the definition references, for the pickers.
        this.fieldsMeta.definition.el.refs = value.refs || {}
        const definition = normalizeDefinition(value.definition)
        delete definition.default_account
        return {
          ...value,
          references: variableReferences(value),
          definition
        }
      },
      cleanFormValue(value) {
        if (editing) {
          const { name, comment, references, definition } = value
          const data = { name, comment, references, definition: inventoryVariables(definition) }
          writeVariableReferences(data)
          return data
        }
        const data = { ...value, definition: normalizeDefinition(value.definition) }
        delete data.target_variables
        delete data.definition.default_account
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
