<template>
  <TwoCol>
    <AutoDetailCard :fields="detailFields" :object="object" :url="url" />
  </TwoCol>
</template>

<script>
import { markRaw } from 'vue'
import AutoDetailCard from '@/components/Cards/DetailCard/auto'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'
import StrategyEntries from './StrategyEntries.vue'

export default {
  name: 'StrategyDetail',
  components: {
    TwoCol,
    AutoDetailCard
  },
  props: {
    object: {
      type: Object,
      default: () => ({})
    }
  },
  data() {
    const {
      strategy_rules: rules,
      strategy_actions: actions,
      rule_relation: relation
    } = this.object
    const isOr = (relation?.value ?? relation) === 'or'
    const ruleLabel = this.$t('Rule')
    return {
      url: `/api/v1/xpack/cloud/strategies/${this.object.id}/`,
      detailFields: [
        'name',
        'priority',
        {
          key:
            rules?.length > 1
              ? `${ruleLabel} (${this.$t(isOr ? 'WFCondition_or' : 'WFCondition_and')})`
              : ruleLabel,
          class: 'strategy-field',
          component: markRaw(StrategyEntries),
          value: rules
        },
        {
          key: this.$t('Action'),
          class: 'strategy-field',
          component: markRaw(StrategyEntries),
          value: actions
        },
        'comment',
        'org_name'
      ]
    }
  }
}
</script>

<style scoped>
:deep(.strategy-field > .el-form-item__label) {
  align-self: flex-start;
}
</style>
