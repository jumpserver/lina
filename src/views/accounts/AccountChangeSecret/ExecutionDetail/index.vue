<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="execution"
    :heading="heading"
  >
    <keep-alive>
      <component :is="config.activeMenu" :object="execution" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { buildAutomationExecutionHeading, automationExecutionTitle } from '@/views/accounts/heading'
import { GenericDetailPage } from '@/layout/components'
import AccountChangeSecretExecutionInfo from './AccountChangeSecretExecutionInfo.vue'
import AccountChangeSecretRecord from './AccountChangeSecretRecord.vue'

export default {
  components: {
    GenericDetailPage,
    AccountChangeSecretExecutionInfo,
    AccountChangeSecretRecord
  },
  computed: {
    heading() {
      return buildAutomationExecutionHeading(this, this.execution)
    }
  },
  data() {
    return {
      execution: { id: '' },
      config: {
        url: '/api/v1/accounts/change-secret-executions',
        activeMenu: 'AccountChangeSecretExecutionInfo',
        actions: {
          hasUpdate: false,
          hasDelete: false
        },
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'AccountChangeSecretExecutionInfo',
            hidden: () => !this.$hasPerm('accounts.view_changesecretexecution')
          }
        ],
        getTitle: automationExecutionTitle
      }
    }
  }
}
</script>

<style scoped></style>
