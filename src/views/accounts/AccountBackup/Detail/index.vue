<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="plan"
    :heading="heading"
  >
    <keep-alive>
      <component :is="config.activeMenu" :object="plan" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { buildAutomationHeading } from '@/views/accounts/heading'
import { GenericDetailPage } from '@/layout/components'
import AccountBackupInfo from './AccountBackupInfo.vue'

export default {
  name: 'AccountBackupDetail',
  components: {
    GenericDetailPage,
    AccountBackupInfo
  },
  computed: {
    heading() {
      return buildAutomationHeading(this, this.plan)
    }
  },
  data() {
    return {
      plan: { name: '', comment: '' },
      config: {
        url: `/api/v1/accounts/account-backup-plans`,
        activeMenu: 'AccountBackupInfo',
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'AccountBackupInfo'
          }
        ]
      }
    }
  }
}
</script>
