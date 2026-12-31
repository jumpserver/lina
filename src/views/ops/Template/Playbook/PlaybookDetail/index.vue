<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="PlaybookDetail"
    :heading="heading"
  >
    <template #headingRightSide>
      <div v-if="isGit" class="project-sync-actions">
        <el-button v-if="taskId" size="small" @click="openTaskLog">
          {{ $t('OpsGitProject.SyncLog') }}
        </el-button>
        <el-button
          v-if="canSync"
          :disabled="syncing"
          :loading="syncing"
          size="small"
          type="primary"
          @click="sync"
        >
          {{ syncing ? $t('OpsGitProject.Syncing') : $t('OpsGitProject.Sync') }}
        </el-button>
      </div>
      <RevisionHeadingActions
        v-else
        :can-edit="canEditRevisions"
        kind="project"
        :resource="PlaybookDetail"
        @changed="reloadObject"
      />
    </template>
    <keep-alive :key="PlaybookDetail.git_commit || 'local'">
      <component :is="config.activeMenu" :object="PlaybookDetail" @changed="reloadObject" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { buildTemplateHeading } from '@/views/ops/heading'
import { GenericDetailPage } from '@/layout/components'
import RevisionHeadingActions from '@/views/ops/Revision/RevisionHeadingActions.vue'
import Revisions from '@/views/ops/Revision/Revisions.vue'
import { refreshRevisionedObject } from '@/views/ops/Revision/refresh'
import PlaybookDetail from '@/views/ops/Template/Playbook/PlaybookDetail/PlaybookDetail'
import Workspace from '@/views/ops/Template/Playbook/PlaybookDetail/Workspace.vue'
import { openTaskPage } from '@/utils/jms'
import { isGitProject, keepPolling, syncStatus, syncUrl } from '@/utils/jms/gitProjects'

const POLL_MS = 3000
const MAX_POLLS = 100

export default {
  components: {
    GenericDetailPage,
    RevisionHeadingActions,
    Revisions,
    PlaybookDetail,
    Workspace
  },
  provide() {
    return {
      opsRevisionKind: 'project',
      opsRevisionCanEdit: () => this.canEditRevisions,
      opsReloadObject: () => this.reloadObject()
    }
  },
  computed: {
    canEdit() {
      return this.$store.getters['opsWorkspace/perms'].edit && this.$hasPerm('ops.change_project')
    },
    isGit() {
      return isGitProject(this.PlaybookDetail)
    },
    // Git projects publish by syncing: no publishing or restoring the draft by hand.
    canEditRevisions() {
      return this.canEdit && !this.isGit
    },
    canSync() {
      return this.canEdit && this.isGit
    },
    // Disabled while a sync runs. A sync whose worker died stays "running"; once the
    // page stops waiting for it, it can be started again.
    syncing() {
      return this.waiting || (this.polling && syncStatus(this.PlaybookDetail) === 'running')
    },
    heading() {
      return buildTemplateHeading(this, this.PlaybookDetail)
    }
  },
  watch: {
    // A new Git project syncs right after it is created: follow it.
    'PlaybookDetail.id': {
      handler() {
        this.stopPolling()
        if (keepPolling(this.PlaybookDetail)) this.poll({})
      }
    }
  },
  beforeUnmount() {
    this.stopPolling()
  },
  methods: {
    async sync() {
      const since = this.PlaybookDetail.last_synced_at || null
      this.waiting = true
      try {
        const data = await this.$axios.post(syncUrl(this.PlaybookDetail.id))
        this.taskId = data?.task_id || ''
        this.$message.success(this.$t('OpsGitProject.SyncStarted'))
      } catch {
        this.waiting = false
        return
      }
      this.poll({ since })
    },
    poll(options) {
      this.stopPolling()
      this.waiting = Boolean(options.since !== undefined)
      this.polls = 0
      this.polling = true
      const tick = async () => {
        this.polls += 1
        try {
          await this.reloadObject()
        } catch {
          // Try again on the next tick.
        }
        if (keepPolling(this.PlaybookDetail, options) && this.polls < MAX_POLLS) {
          this.pollTimer = setTimeout(tick, POLL_MS)
          return
        }
        this.waiting = false
        this.polling = false
        this.pollTimer = null
        this.onSyncFinished(options)
      }
      this.pollTimer = setTimeout(tick, POLL_MS)
    },
    stopPolling() {
      clearTimeout(this.pollTimer)
      this.pollTimer = null
      this.polling = false
    },
    onSyncFinished(options) {
      if (options.since === undefined) return
      const status = syncStatus(this.PlaybookDetail)
      if (status === 'success') this.$message.success(this.$t('OpsGitProject.SyncDone'))
      else if (status === 'failed') this.$message.error(this.$t('OpsGitProject.SyncFailed'))
    },
    openTaskLog() {
      openTaskPage(this.taskId)
    },
    // The draft changed (or was published): refresh the heading and tabs. `data` is
    // the resource an update returned.
    reloadObject(data) {
      if (!this.PlaybookDetail.id) return
      const url = `/api/v1/ops/projects/${this.PlaybookDetail.id}/`
      return refreshRevisionedObject(this, this.PlaybookDetail, url, data)
    }
  },
  data() {
    return {
      PlaybookDetail: {},
      // Waiting for a requested sync to start and finish.
      waiting: false,
      taskId: '',
      pollTimer: null,
      polling: false,
      polls: 0,
      config: {
        getTitle(row) {
          return row['name']
        },
        url: '/api/v1/ops/projects',
        activeMenu: 'PlaybookDetail',
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'PlaybookDetail'
          },
          {
            title: this.$t('Workspace'),
            name: 'Workspace'
          },
          {
            title: this.$t('OpsRevision.Versions'),
            name: 'Revisions'
          }
        ],
        hasRightSide: false
      }
    }
  }
}
</script>

<style scoped>
.project-sync-actions {
  display: inline-flex;
  gap: 8px;
  align-items: center;
}
</style>
