<template>
  <TwoCol>
    <!-- The page resets the margins of alerts: space it with a wrapper. -->
    <div v-if="syncFailed" class="project-sync-error">
      <el-alert :closable="false" :title="$t('OpsGitProject.SyncFailed')" show-icon type="error">
        <template #default>
          <div class="project-sync-error__message">{{ object.sync_error }}</div>
        </template>
      </el-alert>
    </div>
    <AutoDetailCard :excludes="excludes" :object="object" :url="url" />
    <GitProjectCard
      v-if="isGit"
      :can-edit="canEdit"
      :object="object"
      @changed="(data) => $emit('changed', data)"
    />
    <PlaybookLayoutCard :key="layoutKey" :playbook-id="object.id" />
    <template v-if="libraryActions.some((action) => action.has)" #right>
      <QuickActions :actions="libraryActions" :title="$t('OpsLibrary.Title')" icon="nav-shapes" />
    </template>
    <LibraryItemDialog
      v-if="publishing"
      mode="publish"
      resource-type="project"
      :resource="object"
      @close="publishing = false"
      @done="publishing = false"
    />
  </TwoCol>
</template>

<script>
import { QuickActions } from '@/components'
import AutoDetailCard from '@/components/Cards/DetailCard/auto'
import TwoCol from '@/layout/components/Page/TwoColPage.vue'
import LibraryItemDialog from '@/views/ops/Library/LibraryItemDialog.vue'
import PlaybookLayoutCard from './PlaybookLayoutCard.vue'
import GitProjectCard from '../components/GitProjectCard.vue'
import { GIT_FIELDS, GIT_STATE_FIELDS, isGitProject, syncStatus } from '@/utils/jms/gitProjects'
import { libraryActions } from '@/views/ops/Template/libraryActions'

export default {
  components: {
    TwoCol,
    AutoDetailCard,
    GitProjectCard,
    LibraryItemDialog,
    PlaybookLayoutCard,
    QuickActions
  },
  props: {
    object: {
      type: Object,
      default: () => ({})
    }
  },
  emits: ['changed'],
  data() {
    return {
      url: `/api/v1/ops/projects/${this.object.id}/`,
      excludes: [
        'variable',
        'initial_content',
        'path',
        'latest_revision',
        'has_unpublished_changes',
        // Git projects show these in their own card.
        ...GIT_FIELDS,
        ...GIT_STATE_FIELDS
      ],
      publishing: false
    }
  },
  computed: {
    isGit() {
      return isGitProject(this.object)
    },
    syncFailed() {
      return this.isGit && syncStatus(this.object) === 'failed' && this.object.sync_error
    },
    canEdit() {
      return this.$store.getters['opsWorkspace/perms'].edit && this.$hasPerm('ops.change_project')
    },
    // A sync publishing a commit changes the files: reload their layout.
    layoutKey() {
      return `${this.object.id}:${this.object.git_commit || ''}:${this.object.default_entry || ''}`
    },
    libraryActions() {
      return libraryActions(this, () => {
        this.publishing = true
      })
    },
    cardTitle() {
      return this.object.name
    }
  },
  methods: {}
}
</script>

<style lang="scss" scoped>
.project-sync-error {
  margin-bottom: 12px;
}

.project-sync-error__message {
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
