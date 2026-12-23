<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="PlaybookDetail"
    :heading="heading"
  >
    <template #headingRightSide>
      <RevisionHeadingActions
        :can-edit="canEditRevisions"
        kind="project"
        :resource="PlaybookDetail"
        @changed="reloadObject"
      />
    </template>
    <keep-alive>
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
    canEditRevisions() {
      return this.$store.getters['opsWorkspace/perms'].edit && this.$hasPerm('ops.change_project')
    },
    heading() {
      return buildTemplateHeading(this, this.PlaybookDetail)
    }
  },
  methods: {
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

<style scoped></style>
