<template>
  <Page :content-centered="false">
    <template v-if="!showGuide" #headingRightSide>
      <JobCreateMenu joined />
    </template>
    <section v-if="showGuide" class="first-job">
      <el-icon class="first-job-icon"><DocumentAdd /></el-icon>
      <h2>{{ $t('OpsJobConsole.FirstJob') }}</h2>
      <p>{{ $t('OpsJobConsole.FirstJobHelp') }}</p>
      <JobCreateMenu joined />
    </section>
    <div v-else-if="active && cards.length" class="overview">
      <HomeCard
        v-for="card in visibleCards"
        :key="card.route"
        :title="card.title"
        :table-config="card.table"
        @loaded="onCardLoaded(card.route, $event)"
      >
        <template #header-action>
          <el-button
            v-if="card.route !== 'JobManagement'"
            link
            @click="$router.push({ name: card.route })"
          >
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
import { DocumentAdd } from '@element-plus/icons-vue'
import { copyTargets } from '@/views/ops/Library/library'
import { useRunRefresh } from '@/views/ops/Job/useRunRefresh'
import { executionStatusColumns } from '@/views/ops/Execution/columns'
import { QuickActions } from '@/components'
import DetailFormatter from '@/components/Table/TableFormatters/DetailFormatter.vue'
import DateFormatter from '@/components/Table/TableFormatters/DateFormatter.vue'
import { Page } from '@/layout/components'
import { rowLocation, workspaceColumn } from '@/utils/jms/opsWorkspace'
import HomeCard from '@/views/workbench/overview/components/HomeCard.vue'
import JobCreateMenu from '@/views/ops/Job/JobCreateMenu.vue'

export default {
  name: 'JobConsoleOverview',
  setup: useRunRefresh,
  components: { DocumentAdd, HomeCard, JobCreateMenu, Page, QuickActions },
  data() {
    return { active: true, counts: {} }
  },
  // Re-read favorites and recent activity when returning from another collection.
  activated() {
    this.active = true
  },
  deactivated() {
    this.active = false
    this.counts = {}
  },
  methods: {
    onCardLoaded(route, event) {
      if (!this.active) return
      this.counts[route] = event.data.length
      if (route === 'AllExecutions') this.onRunsLoaded(event)
    }
  },
  computed: {
    visibleCards() {
      // A saved job may never have run, been starred or scheduled. Show those
      // jobs instead of inviting the user to recreate them.
      const activity = this.cards.filter((card) => card.route !== 'JobManagement')
      return this.$router.hasRoute('JobManagement') &&
        activity.every((card) => this.counts[card.route] === 0)
        ? this.cards.filter((card) => card.route === 'JobManagement')
        : activity
    },
    showGuide() {
      return (
        this.counts.JobManagement === 0 &&
        !this.$store.getters.currentOrgIsRoot &&
        this.$router.hasRoute('JobCreate') &&
        copyTargets(this.$store.getters['opsWorkspace/workspaces']).length > 0
      )
    },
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
                ...(execution ? { width: '112px', fitWidth: true } : { minWidth: '135px' }),
                showOverflowTooltip: true,
                formatter: DetailFormatter,
                formatterArgs: {
                  can: true,
                  getRoute: ({ row }) => rowLocation(this, row, detail),
                  getTitle: ({ row }) => row[field] || row.id
                }
              },
              workspace_id: {
                ...workspaceColumn(this),
                ...(execution && { width: '88px' })
              },
              ...meta,
              [lastColumn]: {
                label:
                  route === 'JobManagement'
                    ? this.$t('DateCreated')
                    : lastColumn === 'last_used'
                      ? this.$t('RecentlyUsed')
                      : this.$t('LatestExecution'),
                width: execution ? '104px' : '112px',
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
        executionStatusColumns(this.$t)
      )
      add(
        'ScheduledJobs',
        this.$t('OpsWorkspace.ScheduledJobs'),
        'scheduled=true',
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
      add('JobManagement', this.$t('JobList'), 'order=-date_created', 'date_created', {})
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
.first-job {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: clamp(48px, 12vh, 128px) 24px;
  text-align: center;
  background: var(--el-bg-color);
  border-radius: var(--list-corner-radius, 4px);

  .first-job-icon {
    padding: 14px;
    border-radius: 50%;
    background: var(--el-color-primary-light-9);
    color: var(--el-color-primary);
    font-size: 28px;
    box-sizing: content-box;
  }
  h2 {
    margin: 18px 0 8px;
    font-size: 18px;
    font-weight: 600;
  }
  p {
    margin: 0 0 20px;
    max-width: 440px;
    line-height: 1.8;
    color: var(--el-text-color-regular);
  }
}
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
