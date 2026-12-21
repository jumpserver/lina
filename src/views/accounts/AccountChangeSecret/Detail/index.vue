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
import AccountChangeSecretExecutionList from '@/views/accounts/AccountChangeSecret/Executions/AccountChangeSecretExecutionList.vue'
import AccountChangeSecretAsset from './AccountChangeSecretAsset/index.vue'
import AccountChangeSecretInfo from './AccountChangeSecretInfo.vue'

export default {
  components: {
    GenericDetailPage,
    AccountChangeSecretInfo,
    AccountChangeSecretAsset,
    AccountChangeSecretExecutionList
  },
  computed: {
    heading() {
      return buildAutomationHeading(this, this.plan)
    }
  },
  data() {
    return {
      plan: { name: '', username: '', comment: '' },
      config: {
        titlePrefix: this.$t('AccountChangeSecretDetail'),
        activeMenu: 'AccountChangeSecretInfo',
        url: '/api/v1/accounts/change-secret-automations',
        actions: {
          canDelete: this.$hasPerm('accounts.delete_changesecretautomation'),
          canUpdate: this.$hasPerm('accounts.change_changesecretautomation')
        },
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'AccountChangeSecretInfo',
            hidden: () => !this.$hasPerm('accounts.view_changesecretautomation')
          },
          {
            title: this.$t('AssetAndNode'),
            name: 'AccountChangeSecretAsset',
            hidden: () => !this.$hasPerm('accounts.change_changesecretautomation')
          }
        ]
      }
    }
  }
}
</script>

<style scoped></style>
