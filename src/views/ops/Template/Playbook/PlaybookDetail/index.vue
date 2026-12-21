<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="PlaybookDetail"
    :heading="heading"
  >
    <keep-alive>
      <component :is="config.activeMenu" :object="PlaybookDetail" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { buildTemplateHeading } from '@/views/ops/heading'
import { GenericDetailPage } from '@/layout/components'
import PlaybookDetail from '@/views/ops/Template/Playbook/PlaybookDetail/PlaybookDetail'
import Workspace from '@/views/ops/Template/Playbook/PlaybookDetail/Workspace.vue'

export default {
  components: {
    GenericDetailPage,
    PlaybookDetail,
    Workspace
  },
  computed: {
    heading() {
      return buildTemplateHeading(this, this.PlaybookDetail)
    }
  },
  data() {
    return {
      PlaybookDetail: {},
      config: {
        getTitle(row) {
          return row['name']
        },
        url: '/api/v1/ops/playbooks',
        activeMenu: 'PlaybookDetail',
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'PlaybookDetail'
          },
          {
            title: this.$t('Workspace'),
            name: 'Workspace'
          }
        ],
        hasRightSide: false
      }
    }
  }
}
</script>

<style scoped></style>
