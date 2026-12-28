<template>
  <GitSyncStatus v-if="isGit" :project="row" />
  <span v-else>-</span>
</template>

<script>
import { PROJECTS_URL, isGitProject, keepPolling } from '@/utils/jms/gitProjects'
import GitSyncStatus from './GitSyncStatus.vue'

const POLL_MS = 3000
const MAX_POLLS = 100

// The sync status cell of the project list. While a sync runs (a new project syncs right
// after it is created) it refreshes the row, so its version shows once published.
export default {
  name: 'GitSyncCell',
  components: { GitSyncStatus },
  props: {
    row: { type: Object, required: true }
  },
  data() {
    return { timer: null, polls: 0 }
  },
  computed: {
    isGit() {
      return isGitProject(this.row)
    }
  },
  watch: {
    'row.id': {
      immediate: true,
      handler() {
        this.polls = 0
        this.schedule()
      }
    }
  },
  beforeUnmount() {
    clearTimeout(this.timer)
  },
  methods: {
    schedule() {
      clearTimeout(this.timer)
      if (!keepPolling(this.row) || this.polls >= MAX_POLLS) return
      this.timer = setTimeout(this.refresh, POLL_MS)
    },
    async refresh() {
      this.polls += 1
      const id = this.row.id
      try {
        const fresh = await this.$axios.get(`${PROJECTS_URL}${id}/`, {
          disableFlashErrorMsg: true
        })
        if (id !== this.row.id) return
        for (const field of ['kind', 'sync_status', 'sync_error', 'git_commit', 'last_synced_at']) {
          this.row[field] = fresh[field]
        }
        this.row.latest_revision = fresh.latest_revision
      } catch {
        return
      }
      this.schedule()
    }
  }
}
</script>
