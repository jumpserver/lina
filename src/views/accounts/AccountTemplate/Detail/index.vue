<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="object"
    :heading="heading"
  >
    <keep-alive>
      <component :is="config.activeMenu" :object="object" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { GenericDetailPage, TabPage } from '@/layout/components'
import { buildAccountTemplateHeading } from './heading'
import Detail from './Detail.vue'
import Account from './Account'

export default {
  components: {
    GenericDetailPage,
    TabPage,
    Detail,
    Account
  },
  data() {
    return {
      object: {},
      config: {
        url: '/api/v1/accounts/account-templates',
        activeMenu: 'Detail',
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'Detail'
          },
          {
            title: this.$t('Accounts'),
            name: 'Account',
            helpTip: () => (this.object?.id ? this.$t('AccountTemplateUpdateSecretHelpText') : ''),
            hidden: () => !this.$hasPerm('accounts.change_accounttemplate')
          }
        ]
      }
    }
  },
  computed: {
    heading() {
      return buildAccountTemplateHeading(this, this.object)
    }
  }
}
</script>
