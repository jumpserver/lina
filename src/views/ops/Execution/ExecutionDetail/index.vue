<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="JobExecutionDetail"
    :heading="heading"
    @get-object-done="track"
  >
    <template #headingRightSide>
      <el-button
        v-if="JobExecutionDetail.task_id"
        @click="openTaskPage(JobExecutionDetail.task_id)"
      >
        {{ $t('Output') }}
      </el-button>
      <el-button @click="copyLink">{{ $t('OpsJobConsole.CopyLink') }}</el-button>
      <el-button v-if="JobExecutionDetail.can_stop" type="danger" plain @click="stop">
        {{ JobExecutionDetail.date_start ? $t('StopJob') : $t('TaskMonitorRevoke') }}
      </el-button>
    </template>
    <PlayStages
      v-if="
        config.activeMenu === 'JobExecutionDetail' && JobExecutionDetail.summary?.stages?.length
      "
      :execution="JobExecutionDetail"
    />
    <keep-alive>
      <component
        v-if="JobExecutionDetail.id"
        :is="config.activeMenu"
        :object="JobExecutionDetail"
      />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { useRunRefresh } from '@/views/ops/Job/useRunRefresh'
import { stopExecution } from '../queue'
import { openTaskPage } from '@/utils/jms'
import { copyText } from '@/utils/common'
import { rowLocation, rowRequest } from '@/utils/jms/opsWorkspace'
import { buildJobExecutionHeading } from '@/views/ops/heading'
import { GenericDetailPage } from '@/layout/components'
import { hasHostResults } from '@/utils/jms/executionHosts'
import JobExecutionDetail from '@/views/ops/Execution/ExecutionDetail/JobExecutionDetail'
import PlayStages from './PlayStages.vue'
import JobExecutionHosts from '@/views/ops/Execution/ExecutionDetail/JobExecutionHosts.vue'

export default {
  setup: useRunRefresh,
  components: {
    GenericDetailPage,
    PlayStages,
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
  beforeUnmount() {
    this.request?.abort()
  },
  deactivated() {
    this.request?.abort()
  },
  methods: {
    openTaskPage,
    copyLink() {
      const location = rowLocation(this, this.JobExecutionDetail, 'ExecutionDetail')
      location.query.oid = this.$store.state.opsWorkspace.orgId
      copyText(new URL(this.$router.resolve(location).href, window.location.href).href)
    },
    async stop() {
      const row = this.JobExecutionDetail
      await stopExecution(this, row, !row.date_start)
      if (this.JobExecutionDetail.id === row.id) this.refreshExecution()
    },
    track(row) {
      this.onRunsLoaded({ data: [row], refresh: this.refreshExecution })
    },
    async refreshExecution() {
      const row = this.JobExecutionDetail
      if (row.is_finished || this.request) return
      const controller = new AbortController()
      this.request = controller
      try {
        const data = await this.$axios.get(`${this.config.url}/${row.id}/`, {
          ...rowRequest(row.workspace_id),
          signal: controller.signal,
          disableFlashErrorMsg: true
        })
        if (!controller.signal.aborted && this.JobExecutionDetail.id === data?.id) {
          this.JobExecutionDetail = data
        }
      } catch (error) {
        if ([403, 404].includes(error.response?.status) && this.JobExecutionDetail.id === row.id) {
          this.JobExecutionDetail = {}
          this.$message.error(this.$t('ObjectNotFoundOrDeletedMsg'))
        }
      } finally {
        this.request = null
        if (!controller.signal.aborted && this.JobExecutionDetail.id === row.id) {
          this.track(this.JobExecutionDetail)
        }
      }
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
      request: null,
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
