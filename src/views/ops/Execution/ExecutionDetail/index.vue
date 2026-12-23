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
import { hasHostResults } from '@/utils/jms/executionHosts'
import JobExecutionDetail from '@/views/ops/Execution/ExecutionDetail/JobExecutionDetail'
import JobExecutionHosts from '@/views/ops/Execution/ExecutionDetail/JobExecutionHosts.vue'

export default {
  components: {
    GenericDetailPage,
    JobExecutionDetail,
    JobExecutionHosts
  },
  provide() {
    return {
      // The basic tab opens the hosts tab, filtered by status.
      openExecutionHosts: (filter = 'all') => {
        this.hostFilter.value = filter
        this.config.activeMenu = 'JobExecutionHosts'
      },
      // A reactive object rather than a ref, which injection would unwrap.
      hostFilter: this.hostFilter
    }
  },
  computed: {
    heading() {
      return buildJobExecutionHeading(this, this.JobExecutionDetail)
    }
  },
  data() {
    return {
      JobExecutionDetail: {},
      hostFilter: { value: 'all' },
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
          },
          {
            title: this.$t('OpsExecutionHosts.Hosts'),
            name: 'JobExecutionHosts',
            // Executions recorded before per-host results only have their summary.
            hidden: () => !hasHostResults(this.JobExecutionDetail)
          }
        ],
        hasRightSide: false
      }
    }
  }
}
</script>

<style scoped></style>
