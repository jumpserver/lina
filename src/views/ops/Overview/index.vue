<template>
  <Page :content-centered="false">
    <template #headingRightSide>
      <JobCreateMenu joined />
    </template>
    <div v-if="active && cards.length" class="overview">
      <HomeCard
        v-for="card in cards"
        :key="card.route"
        :title="card.title"
        :table-config="card.table"
      >
        <template #header-action>
          <el-button link @click="$router.push({ name: card.route })">
            {{ $t('OpsWorkspace.ViewAll') }}
          </el-button>
        </template>
      </HomeCard>
    </div>
    <QuickActions
      v-else-if="!cards.length"
      :title="$t('OpsWorkspace.QuickLinks')"
      :actions="quickActions"
    />
  </Page>
</template>

<script lang="jsx">
import { executionStatusColumn } from '@/views/ops/Execution/columns'
import { QuickActions } from '@/components'
import DetailFormatter from '@/components/Table/TableFormatters/DetailFormatter.vue'
import DateFormatter from '@/components/Table/TableFormatters/DateFormatter.vue'
import { Page } from '@/layout/components'
import { rowLocation, workspaceColumn } from '@/utils/jms/opsWorkspace'
import HomeCard from '@/views/workbench/overview/components/HomeCard.vue'
import JobCreateMenu from '@/views/ops/Job/JobCreateMenu.vue'

export default {
  name: 'JobConsoleOverview',
  components: { HomeCard, JobCreateMenu, Page, QuickActions },
  data() {
    return { active: true }
  },
  // Re-read favorites and recent activity when returning from another collection.
  activated() {
    this.active = true
  },
  deactivated() {
    this.active = false
  },
  computed: {
    cards() {
      const cards = []
      const add = (route, title, filter, lastColumn, meta) => {
        if (!this.$router.hasRoute(route)) return
        const execution = route === 'AllExecutions'
        const resource = execution ? 'job-executions' : 'job-templates'
        const field = execution ? 'material' : 'name'
        const detail = execution ? 'ExecutionDetail' : 'JobDetail'
        cards.push({
          route,
          title,
          table: {
            name: 'JobConsoleOverview-' + route,
            url: '/api/v1/ops/' + resource + '/?workspace_scope=joined&' + filter,
            hasSelection: false,
            hasPagination: false,
            noPaginationSize: 5,
            columns: [field, 'workspace_id', ...Object.keys(meta), lastColumn],
            columnsMeta: {
              [field]: {
                label: execution ? this.$t('OpsWorkspace.Execution') : this.$t('Job'),
                minWidth: '135px',
                showOverflowTooltip: true,
                formatter: DetailFormatter,
                formatterArgs: {
                  can: true,
                  getRoute: ({ row }) => rowLocation(this, row, detail),
                  getTitle: ({ row }) => row[field] || row.id
                }
              },
              workspace_id: workspaceColumn(this),
              ...meta,
              [lastColumn]: {
                label:
                  lastColumn === 'last_used' ? this.$t('RecentlyUsed') : this.$t('LatestExecution'),
                width: '112px',
                formatter: DateFormatter,
                formatterArgs: { relative: true }
              },
              actions: { has: false }
            }
          }
        })
      }
      add('FavoriteJobs', this.$t('OpsJobConsole.Favorites'), 'favorites=1', 'date_last_run', {})
      add('RecentJobs', this.$t('RecentlyUsed'), 'recent=1', 'last_used', {})
      add(
        'AllExecutions',
        this.$t('OpsWorkspace.RecentExecutions'),
        'order=-date_created',
        'date_created',
        {
          is_success: executionStatusColumn(this.$t)
        }
      )
      add(
        'ScheduledJobs',
        this.$t('OpsWorkspace.ScheduledJobs'),
        'is_periodic=true',
        'date_last_run',
        {
          periodic_display: {
            label: this.$t('OpsWorkspace.Schedule'),
            minWidth: '108px',
            showOverflowTooltip: true,
            formatter: (row) =>
              row.schedule_paused_reason ? (
                <span class="text-warning" title={row.schedule_paused_reason}>
                  {this.$t('OpsWorkspace.SchedulePaused')}
                </span>
              ) : (
                row.periodic_display || '-'
              )
          }
        }
      )
      return cards
    },
    quickActions() {
      return [
        { title: this.$t('OpsWorkspace.AllWorkspaces'), name: 'OpsWorkspaceList' },
        { title: this.$t('OpsLibrary.Title'), name: 'OpsLibrary' }
      ].map(({ title, name }) => ({
        title,
        has: this.$router.hasRoute(name),
        attrs: { type: 'primary', label: this.$t('Open') },
        callbacks: { click: () => this.$router.push({ name }) }
      }))
    }
  }
}
</script>

<style lang="scss" scoped>
.overview {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 520px), 1fr));
  gap: 16px;
  > .home-card {
    margin-bottom: 0;
    min-width: 0;
  }
  > .home-card:last-child:nth-child(odd) {
    grid-column: 1 / -1;
  }
}
</style>
