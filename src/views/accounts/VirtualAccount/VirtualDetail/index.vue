<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="account"
    :heading="heading"
  >
    <keep-alive>
      <component :is="config.activeMenu" :object="account" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { buildVirtualAccountHeading } from '@/views/accounts/heading'
import GenericDetailPage from '@/layout/components/GenericDetailPage/index.vue'
import Detail from './Detail.vue'

export default {
  name: 'VirtualAccountDetail',
  components: { GenericDetailPage, Detail },
  computed: {
    heading() {
      return buildVirtualAccountHeading(this, this.account)
    }
  },
  data() {
    return {
      account: {},
      config: {
        object: null,
        activeMenu: 'Detail',
        url: '/api/v1/accounts/virtual-accounts/',
        actions: {
          hasDelete: false,
          canUpdate: () =>
            this.account.alias === '@USER' &&
            !this.$store.getters.currentOrgIsRoot &&
            this.$hasPerm('accounts.change_virtualaccount'),
          updateRoute: 'VirtualAccountUpdate'
        },
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'Detail'
          }
        ]
      }
    }
  }
}
</script>
