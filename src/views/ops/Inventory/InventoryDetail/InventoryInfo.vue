<template>
  <TwoCol>
    <AutoDetailCard :excludes="excludes" :object="object" :url="url" />
    <IBox :title="$t('OpsInventory.VariableSettings')">
      <TargetsView v-if="variables" :definition="variables" />
      <BindingsSummary
        :variable-sets="object.variable_sets || []"
        :credentials="object.credentials || []"
      />
    </IBox>
    <template #right>
      <ActionPanel :count="usedBy.length" :title="$t('OpsCredential.UsedBy')" icon="nav-template">
        <UsedBy :items="usedBy" />
      </ActionPanel>
    </template>
  </TwoCol>
</template>

<script>
import ActionPanel from '@/components/Cards/ActionPanel.vue'
import AutoDetailCard from '@/components/Cards/DetailCard/auto'
import { IBox } from '@/components'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'
import BindingsSummary from '@/views/ops/Binding/BindingsSummary.vue'
import UsedBy from '@/views/ops/Binding/UsedBy.vue'
import TargetsView from '../components/TargetsView.vue'

export default {
  components: {
    BindingsSummary,
    ActionPanel,
    AutoDetailCard,
    IBox,
    TargetsView,
    TwoCol,
    UsedBy
  },
  props: {
    object: { type: Object, default: () => ({}) }
  },
  data() {
    return {
      url: `/api/v1/ops/inventories/${this.object.id}/`,
      excludes: [
        'definition',
        'variable_sets',
        'credentials',
        'refs',
        'used_by',
        'workspace_id',
        'summary',
        'has_unpublished_changes'
      ]
    }
  },
  computed: {
    usedBy() {
      return this.object.used_by || []
    },
    variables() {
      const { groups = [], vars = {} } = this.object.definition || {}
      const withVars = groups
        .filter((group) => Object.keys(group.vars || {}).length)
        .map(({ name, vars }) => ({ name, vars }))
      return withVars.length || Object.keys(vars).length ? { groups: withVars, vars } : null
    }
  }
}
</script>
