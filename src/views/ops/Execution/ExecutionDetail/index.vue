<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="JobExecutionDetail"
    :heading="heading"
  >
    <keep-alive>
      <component :is="config.activeMenu" :object="JobExecutionDetail" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { buildJobExecutionHeading } from '@/views/ops/heading'
import { GenericDetailPage } from '@/layout/components'
import JobExecutionDetail from '@/views/ops/Execution/ExecutionDetail/JobExecutionDetail'

export default {
  components: {
    GenericDetailPage,
    JobExecutionDetail
  },
  computed: {
    heading() {
      return buildJobExecutionHeading(this, this.JobExecutionDetail)
    }
  },
  data() {
    return {
      JobExecutionDetail: {},
      config: {
        getTitle(row) {
          return row.job?.name || row.name || row.id
        },
        url: '/api/v1/ops/job-executions',
        activeMenu: 'JobExecutionDetail',
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'JobExecutionDetail'
          }
        ],
        actions: { hasUpdate: false, hasDelete: false }
      }
    }
  }
}
</script>

<style scoped></style>
