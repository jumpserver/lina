<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="JobDetail"
    :heading="heading"
  >
    <template #headingRightSide>
      <RevisionHeadingActions
        :can-edit="canEditRevisions"
        kind="jobTemplate"
        :resource="JobDetail"
        @changed="reloadObject"
      />
      <el-button
        v-if="canPublishToLibrary"
        class="job-detail__library"
        size="small"
        @click="publishing = true"
      >
        {{ $t('OpsLibrary.Publish') }}
      </el-button>
    </template>
    <keep-alive>
      <component :is="config.activeMenu" :object="JobDetail" @changed="reloadObject" />
    </keep-alive>
    <LibraryItemDialog
      v-if="publishing"
      mode="publish"
      resource-type="job_template"
      :resource="JobDetail"
      @close="publishing = false"
      @done="publishing = false"
    />
  </GenericDetailPage>
</template>

<script>
import { buildJobHeading } from '@/views/ops/heading'
import { GenericDetailPage } from '@/layout/components'
import LibraryItemDialog from '@/views/ops/Library/LibraryItemDialog.vue'
import RevisionHeadingActions from '@/views/ops/Revision/RevisionHeadingActions.vue'
import Revisions from '@/views/ops/Revision/Revisions.vue'
import { refreshRevisionedObject } from '@/views/ops/Revision/refresh'
import JobDetail from '@/views/ops/Job/JobDetail/JobDetail'
import JobHistory from '@/views/ops/Job/JobDetail/JobHistory'

export default {
  components: {
    GenericDetailPage,
    LibraryItemDialog,
    RevisionHeadingActions,
    Revisions,
    JobDetail,
    JobHistory
  },
  provide() {
    return {
      opsRevisionKind: 'jobTemplate',
      opsRevisionCanEdit: () => this.canEditRevisions,
      opsReloadObject: () => this.reloadObject()
    }
  },
  computed: {
    canEditRevisions() {
      return (
        this.$store.getters['opsWorkspace/perms'].edit && this.$hasPerm('ops.change_jobtemplate')
      )
    },
    heading() {
      return buildJobHeading(this, this.JobDetail)
    },
    // System administrators publish a published revision to the template market.
    canPublishToLibrary() {
      return this.$hasPerm('ops.add_libraryitem') && Boolean(this.JobDetail.latest_revision)
    }
  },
  methods: {
    // The draft changed (or was published): refresh the heading and tabs. `data` is
    // the resource an update returned.
    reloadObject(data) {
      if (!this.JobDetail.id) return
      this.$emit('reload-table')
      const url = `/api/v1/ops/job-templates/${this.JobDetail.id}/`
      return refreshRevisionedObject(this, this.JobDetail, url, data)
    }
  },
  data() {
    return {
      JobDetail: {},
      publishing: false,
      config: {
        getTitle(row) {
          return row['name']
        },
        url: '/api/v1/ops/job-templates',
        activeMenu: 'JobDetail',
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'JobDetail'
          },
          {
            title: this.$t('History'),
            name: 'JobHistory'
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
.job-detail__library {
  margin-left: 8px;
}
</style>
