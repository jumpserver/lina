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
import AccountPushExecutionInfo from './AccountPushExecutionInfo.vue'

export default {
  components: {
    GenericDetailPage,
    AccountPushExecutionInfo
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
        url: '/api/v1/accounts/push-account-executions',
        activeMenu: 'AccountPushExecutionInfo',
        actions: {
          hasUpdate: false,
          hasDelete: false
        },
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'AccountPushExecutionInfo',
            hidden: () => !this.$hasPerm('accounts.view_pushaccountexecution')
          }
        ],
        getTitle: automationExecutionTitle
      }
    }
  }
}
</script>

<style scoped></style>
