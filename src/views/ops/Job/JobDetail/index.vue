<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="JobDetail"
    :heading="heading"
  >
    <keep-alive>
      <component :is="config.activeMenu" :object="JobDetail" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { buildJobHeading } from '@/views/ops/heading'
import { GenericDetailPage } from '@/layout/components'
import JobDetail from '@/views/ops/Job/JobDetail/JobDetail'
import JobHistory from '@/views/ops/Job/JobDetail/JobHistory'

export default {
  components: {
    GenericDetailPage,
    JobDetail,
    JobHistory
  },
  computed: {
    heading() {
      return buildJobHeading(this, this.JobDetail)
    }
  },
  data() {
    return {
      JobDetail: {},
      config: {
        getTitle(row) {
          return row['name']
        },
        url: '/api/v1/ops/jobs',
        activeMenu: 'JobDetail',
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'JobDetail'
          },
          {
            title: this.$t('History'),
            name: 'JobHistory'
          }
        ],
        hasRightSide: Boolean(this.$context.getScope('overlay')?.getRowActions),
        actions: {
          canUpdate: () => this.$hasPerm('ops.change_job') && !this.$store.getters.currentOrgIsRoot,
          canDelete: () => this.$hasPerm('ops.delete_job'),
          updateRoute: ({ object }) => ({
            name: 'JobUpdate',
            query: { _type: object.type.value }
          })
        }
      }
    }
  }
}
</script>

<style scoped></style>
