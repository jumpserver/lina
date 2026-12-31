<template>
  <DetailCard :items="items" :title="$t('OpsGitProject.Repository')" class="git-project-card" />
</template>

<script>
import { markRaw } from 'vue'
import DetailCard from '@/components/Cards/DetailCard/index.vue'
import CommitSha from './CommitSha.vue'
import GitSyncStatus from './GitSyncStatus.vue'
import HostKeyFingerprints from './HostKeyFingerprints.vue'

// Where a Git project syncs from and how its last sync went.
export default {
  name: 'GitProjectCard',
  components: { DetailCard },
  props: {
    object: { type: Object, required: true },
    canEdit: { type: Boolean, default: false }
  },
  emits: ['changed'],
  computed: {
    items() {
      const project = this.object
      const ref = project.git_ref
        ? `${project.git_ref_type?.label || ''} ${project.git_ref}`.trim()
        : '-'
      return [
        { key: this.$t('OpsGitProject.Url'), value: project.git_url || '-' },
        ...(project.manifest
          ? [
              { key: this.$t('ConfigurationFile'), value: '.jumpserver/manifest.json' },
              ...(project.manifest.name
                ? [{ key: this.$t('Name'), value: project.manifest.name }]
                : []),
              ...(project.manifest.description
                ? [{ key: this.$t('Description'), value: project.manifest.description }]
                : [])
            ]
          : []),
        { key: this.$t('OpsGitProject.Ref'), value: ref },
        { key: this.$t('OpsGitProject.Credential'), value: project.git_credential?.name || '-' },
        {
          key: this.$t('OpsGitProject.SyncBeforeRun'),
          value: project.sync_before_run ? this.$t('Yes') : this.$t('No')
        },
        {
          key: this.$t('OpsGitProject.CurrentCommit'),
          component: markRaw(CommitSha),
          sha: project.git_commit || ''
        },
        {
          key: this.$t('OpsGitProject.SyncStatus'),
          component: markRaw(GitSyncStatus),
          project
        },
        { key: this.$t('OpsGitProject.LastSynced'), value: project.last_synced_at || '-' },
        {
          key: this.$t('OpsGitProject.HostKey'),
          component: markRaw(HostKeyFingerprints),
          projectId: project.id,
          fingerprints: project.git_host_key_fingerprints || [],
          canReset: this.canEdit,
          done: () => this.$emit('changed')
        }
      ]
    }
  }
}
</script>
