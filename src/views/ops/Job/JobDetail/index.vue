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
    </template>
    <keep-alive>
      <component :is="config.activeMenu" :object="JobDetail" @changed="reloadObject" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { buildJobHeading } from '@/views/ops/heading'
import { GenericDetailPage } from '@/layout/components'
import RevisionHeadingActions from '@/views/ops/Revision/RevisionHeadingActions.vue'
import Revisions from '@/views/ops/Revision/Revisions.vue'
import { refreshRevisionedObject } from '@/views/ops/Revision/refresh'
import JobDetail from '@/views/ops/Job/JobDetail/JobDetail'
import JobHistory from '@/views/ops/Job/JobDetail/JobHistory'

export default {
  components: {
    GenericDetailPage,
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
      return this.$store.getters['opsWorkspace/perms'].edit && this.$hasPerm('ops.change_jobtemplate')
    },
    heading() {
      return buildJobHeading(this, this.JobDetail)
    }
  },
  methods: {
    // The draft changed (or was published): refresh the heading and tabs. `data` is
    // the resource an update returned.
    reloadObject(data) {
      if (!this.JobDetail.id) return
      const url = `/api/v1/ops/job-templates/${this.JobDetail.id}/`
      return refreshRevisionedObject(this, this.JobDetail, url, data)
    }
  },
  data() {
    return {
      JobDetail: {},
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

<style scoped></style>
