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
import { buildCloudAccountHeading } from '@/views/assets/Cloud/heading'
import { GenericDetailPage, TabPage } from '@/layout/components'
import TaskSyncAssetList from './TaskSyncAssetList'
import TaskHistoryList from './TaskHistoryList'
import PendingReleaseBindingList from './PendingReleaseBindingList'
import AccountDetail from './AccountDetail'

export default {
  components: {
    GenericDetailPage,
    TaskSyncAssetList,
    TaskHistoryList,
    PendingReleaseBindingList,
    AccountDetail,
    TabPage
  },
  computed: {
    heading() {
      return buildCloudAccountHeading(this, this.Account)
    }
  },
  data() {
    return {
      Account: {
        name: '',
        provider: '',
        provider_display: '',
        validity_display: '',
        comment: '',
        date_created: '',
        created_by: '',
        task: {}
      },
      config: {
        url: `/api/v1/xpack/cloud/accounts`,
        hasRightSide: false,
        activeMenu: 'AccountDetail',
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'AccountDetail'
          },
          {
            title: this.$t('SyncInstanceTaskHistoryList'),
            name: 'TaskHistoryList',
            hidden: () => {
              return !this.Account.task?.id
            }
          },
          {
            title: this.$t('SyncInstanceTaskHistoryAssetList'),
            name: 'TaskSyncAssetList',
            hidden: () => {
              return !this.Account.task?.id
            }
          },
          {
            title: this.$t('PendingReleaseAssets'),
            name: 'PendingReleaseBindingList',
            hidden: () => {
              return !this.Account.task?.id
            }
          }
        ]
      }
    }
  }
}
</script>

<style lang="scss" scoped></style>
