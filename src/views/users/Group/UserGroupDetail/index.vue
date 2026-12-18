<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="group"
    :heading="heading"
  >
    <keep-alive>
      <component :is="config.activeMenu" :object="group" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { GenericDetailPage } from '@/layout/components'
import GroupInfo from './GroupInfo'
import GroupUser from './GroupUser'
import { compactMeta } from '@/layout/components/GenericDetailPage/heading'

export default {
  components: {
    GenericDetailPage,
    GroupInfo,
    GroupUser
  },
  data() {
    return {
      group: { name: '', comment: '', users: [] },
      config: {
        url: '/api/v1/users/groups/',
        activeMenu: 'GroupInfo',
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'GroupInfo'
          },
          {
            title: this.$t('UserList'),
            name: 'GroupUser'
          }
        ]
      }
    }
  },
  computed: {
    heading() {
      if (!this.group?.id) return null
      const count = (this.group.users || []).length
      return {
        meta: compactMeta([
          { key: 'users', text: this.$t('DetailHeading.UserCount', { count }) },
          { key: 'comment', text: this.group.comment, title: this.group.comment }
        ])
      }
    }
  },
  methods: {
    handleTabClick(tab) {
      this.$log.debug('Current nav is: ', this.config.activeMenu)
    }
  }
}
</script>

<style lang="scss" scoped>
:deep(table.CardTable) {
  table-layout: auto !important;
}
</style>
