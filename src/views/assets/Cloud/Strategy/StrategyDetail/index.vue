<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="Account"
    :heading="heading"
  >
    <keep-alive>
      <component :is="config.activeMenu" :object="Account" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { buildStrategyHeading } from '@/views/assets/Cloud/heading'
import { GenericDetailPage, TabPage } from '@/layout/components'
import StrategyDetail from './StrategyDetail'

export default {
  components: {
    GenericDetailPage,
    StrategyDetail,
    TabPage
  },
  computed: {
    heading() {
      return buildStrategyHeading(this, this.Account)
    }
  },
  data() {
    return {
      Account: {
        name: '',
        strategy_rules: [],
        strategy_actions: [],
        comment: ''
      },
      config: {
        url: `/api/v1/xpack/cloud/strategies`,
        activeMenu: 'StrategyDetail',
        submenu: [
          {
            title: this.$t('Strategy'),
            name: 'StrategyDetail'
          }
        ],
        actions: {
          canUpdate: () => {
            return this.Account.name !== 'default'
          },
          canDelete: () => {
            return this.Account.name !== 'default'
          },
          deleteSuccessRoute: 'CloudAccountList',
          updateCallback: () => {
            const id = this.$context.get('id')
            const routeName = 'CloudStrategyUpdate'
            this.$router.push({
              name: routeName,
              params: { id: id }
            })
          }
        }
      }
    }
  }
}
</script>

<style lang="scss" scoped></style>
