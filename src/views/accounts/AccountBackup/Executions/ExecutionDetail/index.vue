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
import AccountBackupExecutionInfo from './AccountBackupExecutionInfo.vue'

export default {
  name: 'AccountBackupExecutionDetail',
  components: {
    GenericDetailPage,
    AccountBackupExecutionInfo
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
        url: '/api/v1/accounts/account-backup-plan-executions',
        activeMenu: 'AccountBackupExecutionInfo',
        actions: {
          hasUpdate: false,
          hasDelete: false
        },
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'AccountBackupExecutionInfo'
          }
        ],
        getTitle: automationExecutionTitle
      }
    }
  }
}
</script>

<style scoped></style>
