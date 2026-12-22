<template>
  <Page :title="$t('Overview')">
    <div class="ops-overview">
      <nav
        v-if="links.length"
        class="ops-overview__links"
        :aria-label="$t('OpsWorkspace.QuickLinks')"
      >
        <router-link v-for="link in links" :key="link.key" :to="link.to" class="ops-overview__link">
          <svg-icon :icon-class="link.icon" />
          <span>{{ link.title }}</span>
        </router-link>
      </nav>

      <div class="ops-overview__grid">
        <IBox v-if="canViewJobs" class="ops-overview__panel">
          <template #header>
            <div class="ops-overview__panel-head">
              <h5>{{ $t('OpsWorkspace.ScheduledJobs') }}</h5>
              <router-link :to="{ name: 'JobManagement' }">{{
                $t('OpsWorkspace.ViewAll')
              }}</router-link>
            </div>
          </template>
          <div v-loading="loadingJobs" class="ops-overview__list">
            <router-link
              v-for="job in scheduledJobs"
              :key="job.id"
              :to="{ name: 'JobDetail', params: { id: job.id } }"
              class="ops-overview__row"
              :class="{ 'is-paused': job.schedule_paused_reason }"
            >
              <span class="ops-overview__row-main">
                <span class="ops-overview__row-title">{{ job.name }}</span>
                <span v-if="job.schedule_paused_reason" class="ops-overview__paused">
                  <el-icon><WarningFilled /></el-icon>
                  {{ $t('OpsWorkspace.SchedulePaused') }}: {{ job.schedule_paused_reason }}
                </span>
                <span v-else class="ops-overview__row-sub">{{ job.periodic_display || '-' }}</span>
              </span>
              <span class="ops-overview__row-side">
                {{ job.date_last_run ? formatDate(job.date_last_run) : '-' }}
              </span>
            </router-link>
            <el-empty
              v-if="!loadingJobs && !scheduledJobs.length"
              :image-size="64"
              :description="$t('OpsWorkspace.NoScheduledJobs')"
            />
          </div>
        </IBox>

        <IBox v-if="canViewExecutions" class="ops-overview__panel">
          <template #header>
            <div class="ops-overview__panel-head">
              <h5>{{ $t('OpsWorkspace.RecentExecutions') }}</h5>
              <router-link :to="{ name: 'Execution' }">{{
                $t('OpsWorkspace.ViewAll')
              }}</router-link>
            </div>
          </template>
          <div v-loading="loadingExecutions" class="ops-overview__list">
            <router-link
              v-for="execution in executions"
              :key="execution.id"
              :to="{ name: 'ExecutionDetail', params: { id: execution.id } }"
              class="ops-overview__row"
            >
              <span class="ops-overview__status" :class="`is-${executionStatus(execution).level}`">
                {{ executionStatus(execution).text }}
              </span>
              <span class="ops-overview__row-main">
                <span class="ops-overview__row-title">{{ executionTitle(execution) }}</span>
                <span class="ops-overview__row-sub">
                  {{ [execution.job_type, execution.creator_display].filter(Boolean).join(' · ') }}
                </span>
              </span>
              <span class="ops-overview__row-side">{{ formatDate(execution.date_created) }}</span>
            </router-link>
            <el-empty
              v-if="!loadingExecutions && !executions.length"
              :image-size="64"
              :description="$t('OpsWorkspace.NoRecentExecutions')"
            />
          </div>
        </IBox>
      </div>
    </div>
  </Page>
</template>

<script>
import { mapGetters } from 'vuex'
import IBox from '@/components/Common/IBox/index.vue'
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import { Page } from '@/layout/components'
import { HOME_TABS, JOB_CENTER_PATH, workspaceRequestConfig } from '@/utils/jms/opsWorkspace'
import { sortScheduledJobs } from './overview'

const RECENT_EXECUTIONS = 8
const SCHEDULED_JOBS = 20

// The first tab of a workspace: shortcuts, scheduled jobs (paused ones first, with the
// reason) and the latest executions.
export default {
  name: 'OpsWorkspaceOverview',
  components: { IBox, Page },
  data() {
    return {
      executions: [],
      scheduledJobs: [],
      loadingExecutions: false,
      loadingJobs: false
    }
  },
  computed: {
    ...mapGetters('opsWorkspace', ['perms']),
    workspaceId() {
      return this.$route.params.workspaceId
    },
    canViewJobs() {
      return this.$hasPerm('ops.view_job')
    },
    canViewExecutions() {
      return this.$hasPerm('ops.view_jobexecution')
    },
    links() {
      const links = [
        {
          key: 'job',
          route: 'JobCreate',
          icon: 'nav-tasks',
          title: this.$t('JobCreate'),
          show: this.perms.edit
        },
        {
          key: 'quick',
          route: 'QuickAdhoc',
          icon: 'nav-bolt',
          title: this.$t('OpsWorkspace.QuickRun'),
          show: this.perms.quickRun
        },
        {
          key: 'transfer',
          route: 'OpsFileTransfer',
          icon: 'nav-transfer',
          title: this.$t('OpsWorkspace.TransferFiles'),
          show: this.perms.quickRun
        },
        {
          key: 'templates',
          route: 'Template',
          icon: 'nav-template',
          title: this.$t('TemplateManagement'),
          show: true
        }
      ]
      const result = links
        .filter((link) => link.show && this.$router.hasRoute(link.route))
        .map((link) => ({ ...link, to: { name: link.route } }))
      if (this.$hasPerm('ops.view_adhoc|ops.view_playbook')) {
        result.push({
          key: 'library',
          icon: 'nav-shapes',
          title: this.$t('OpsLibrary.Title'),
          to: { path: JOB_CENTER_PATH, query: { tab: HOME_TABS.library } }
        })
      }
      return result
    }
  },
  created() {
    this.load()
  },
  methods: {
    requestConfig() {
      // Name the workspace explicitly: the request may finish after the user moved on.
      return workspaceRequestConfig(this.workspaceId, { disableFlashErrorMsg: true })
    },
    load() {
      if (this.canViewJobs) this.loadJobs()
      if (this.canViewExecutions) this.loadExecutions()
    },
    async loadJobs() {
      this.loadingJobs = true
      try {
        const query = new URLSearchParams({ is_periodic: 'true', limit: String(SCHEDULED_JOBS) })
        const data = await this.$axios.get(`/api/v1/ops/jobs/?${query}`, this.requestConfig())
        this.scheduledJobs = sortScheduledJobs(data?.results || data || [])
      } catch {
        this.scheduledJobs = []
      } finally {
        this.loadingJobs = false
      }
    },
    async loadExecutions() {
      this.loadingExecutions = true
      try {
        const query = new URLSearchParams({
          limit: String(RECENT_EXECUTIONS),
          order: '-date_created'
        })
        const data = await this.$axios.get(
          `/api/v1/ops/job-executions/?${query}`,
          this.requestConfig()
        )
        this.executions = data?.results || data || []
      } catch {
        this.executions = []
      } finally {
        this.loadingExecutions = false
      }
    },
    formatDate(value) {
      return toSafeLocalDateStr(value)
    },
    executionTitle(execution) {
      return execution.job?.name || execution.material || execution.id
    },
    executionStatus(execution) {
      if (!execution.is_finished) {
        return execution.date_start
          ? { level: 'running', text: this.$t('Running') }
          : { level: 'running', text: this.$t('Pending') }
      }
      return execution.is_success
        ? { level: 'success', text: this.$t('Success') }
        : { level: 'failed', text: this.$t('Failed') }
    }
  }
}
</script>

<style lang="scss" scoped>
.ops-overview {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.ops-overview__links {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.ops-overview__link {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 14px;
  color: var(--el-text-color-primary);
  font-size: 13px;
  background-color: var(--page-background-color, #fff);
  border: 1px solid var(--panel-border-color, var(--el-border-color));
  border-radius: var(--list-corner-radius, 4px);

  .svg-icon {
    color: var(--el-color-primary);
  }

  &:hover {
    border-color: var(--el-color-primary-light-5);
  }

  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: 2px;
  }
}

.ops-overview__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(360px, 1fr));
  gap: 16px;
  align-items: start;
}

.ops-overview__panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;

  h5 {
    margin: 0;
    font-size: 14px;
    font-weight: 500;
  }

  a {
    color: var(--el-color-primary);
    font-size: 12px;
  }
}

.ops-overview__list {
  display: flex;
  flex-direction: column;
  min-height: 80px;
  margin: 0 -20px;
}

.ops-overview__row {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  padding: 10px 20px;
  color: var(--el-text-color-regular);
  border-bottom: 1px solid var(--panel-border-color, var(--el-border-color-lighter));

  &:last-of-type {
    border-bottom: 0;
  }

  &:hover {
    background-color: var(--el-fill-color-light);
  }

  &.is-paused {
    background-color: var(--el-color-warning-light-9);
  }
}

.ops-overview__row-main {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.ops-overview__row-title {
  overflow: hidden;
  color: var(--el-text-color-primary);
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ops-overview__row-sub,
.ops-overview__row-side {
  overflow: hidden;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ops-overview__row-side {
  flex: none;
}

.ops-overview__paused {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--el-color-warning-dark-2, var(--el-color-warning));
  font-size: 12px;
}

.ops-overview__status {
  flex: none;
  min-width: 52px;
  font-size: 12px;

  &.is-success {
    color: var(--el-color-success);
  }

  &.is-failed {
    color: var(--el-color-danger);
  }

  &.is-running {
    color: var(--el-color-warning);
  }
}
</style>
