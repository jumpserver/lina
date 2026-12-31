<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="JobExecutionDetail"
    :heading="heading"
    :clear-query-keys-on-tab-change="['hostStatus']"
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
    <keep-alive v-if="JobExecutionDetail.id" :key="JobExecutionDetail.id">
      <component :is="config.activeMenu" :object="JobExecutionDetail" />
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
import { hasHostResults, HOST_STATUSES } from '@/utils/jms/executionHosts'
import { isOverlayRuntime } from '@/libs/context/runtime'
import JobExecutionDetail from '@/views/ops/Execution/ExecutionDetail/JobExecutionDetail'
import PlayStages from './PlayStages.vue'
import JobExecutionHosts from '@/views/ops/Execution/ExecutionDetail/JobExecutionHosts.vue'

function hostTabQuery(status) {
  return { tab: 'JobExecutionHosts', hostStatus: status === 'all' ? undefined : status }
}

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
      openExecutionHosts: this.openExecutionHosts,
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
  watch: {
    // The hosts tab is hidden until the execution and its host counts have loaded.
    executionQuery(query) {
      if (query?.tab === 'JobExecutionHosts') this.showHosts(query.hostStatus)
    }
  },
  methods: {
    openTaskPage,
    showHosts(status) {
      this.hostFilter.value =
        HOST_STATUSES.includes(status) && this.JobExecutionDetail.host_counts?.[status] > 0
          ? status
          : 'all'
      this.config.activeMenu = 'JobExecutionHosts'
    },
    openExecutionHosts(status = 'all') {
      if (!this.executionQuery) return this.showHosts(status)
      const { path, query, hash } = this.$route
      return this.$router.replace({ path, query: { ...query, ...hostTabQuery(status) }, hash })
    },
    copyLink() {
      const location = rowLocation(this, this.JobExecutionDetail, 'ExecutionDetail')
      location.query.oid = this.$store.state.opsWorkspace.orgId
      if (this.config.activeMenu === 'JobExecutionHosts') {
        Object.assign(location.query, hostTabQuery(this.hostFilter.value))
      }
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
    executionQuery() {
      const { name, params, query } = this.$route
      if (
        isOverlayRuntime(this) ||
        name !== 'ExecutionDetail' ||
        params.id !== this.JobExecutionDetail.id
      ) {
        return null
      }
      return hasHostResults(this.JobExecutionDetail) ? query : null
    },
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
        actions: { hasUpdate: false, hasDelete: false }
      }
    }
  }
}
</script>

<style scoped></style>
