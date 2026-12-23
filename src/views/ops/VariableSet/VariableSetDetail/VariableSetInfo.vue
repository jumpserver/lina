<template>
  <TwoCol>
    <AutoDetailCard :excludes="excludes" :object="object" :url="url" />
    <template #right>
      <ActionPanel
        :count="variables.length"
        :title="$t('OpsVariableSet.Variables')"
        icon="nav-sliders"
      >
        <VariablesTable :variables="variables" />
      </ActionPanel>
      <ActionPanel :count="usedBy.length" :title="$t('OpsCredential.UsedBy')" icon="nav-template">
        <UsedBy :items="usedBy" />
      </ActionPanel>
    </template>
  </TwoCol>
</template>

<script>
import ActionPanel from '@/components/Cards/ActionPanel.vue'
import AutoDetailCard from '@/components/Cards/DetailCard/auto'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'
import UsedBy from '@/views/ops/Binding/UsedBy.vue'
import VariablesTable from './VariablesTable.vue'

export default {
  components: { ActionPanel, AutoDetailCard, TwoCol, UsedBy, VariablesTable },
  props: {
    object: { type: Object, default: () => ({}) }
  },
  data() {
    return {
      url: `/api/v1/ops/variable-sets/${this.object.id}/`,
      excludes: ['variables', 'used_by', 'workspace_id']
    }
  },
  computed: {
    variables() {
      return this.object.variables || []
    },
    usedBy() {
      return this.object.used_by || []
    }
  }
}
</script>
