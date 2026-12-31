<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="AdhocDetail"
    :heading="heading"
  >
    <template #headingRightSide>
      <RevisionHeadingActions
        :can-edit="canEditRevisions"
        kind="script"
        :resource="AdhocDetail"
        @changed="reloadObject"
      />
    </template>
    <keep-alive>
      <component :is="config.activeMenu" :object="AdhocDetail" @changed="reloadObject" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { buildTemplateHeading } from '@/views/ops/heading'
import { GenericDetailPage } from '@/layout/components'
import RevisionHeadingActions from '@/views/ops/Revision/RevisionHeadingActions.vue'
import Revisions from '@/views/ops/Revision/Revisions.vue'
import { refreshRevisionedObject } from '@/views/ops/Revision/refresh'
import AdhocDetail from '@/views/ops/Template/Adhoc/AdhocDetail/AdhocDetail'

export default {
  components: {
    GenericDetailPage,
    RevisionHeadingActions,
    Revisions,
    AdhocDetail
  },
  provide() {
    return {
      opsRevisionKind: 'script',
      opsRevisionCanEdit: () => this.canEditRevisions,
      opsReloadObject: () => this.reloadObject()
    }
  },
  computed: {
    canEditRevisions() {
      return this.$store.getters['opsWorkspace/perms'].edit && this.$hasPerm('ops.change_script')
    },
    heading() {
      return buildTemplateHeading(this, this.AdhocDetail)
    }
  },
  methods: {
    // The draft changed (or was published): refresh the heading and tabs. `data` is
    // the resource an update returned.
    reloadObject(data) {
      if (!this.AdhocDetail.id) return
      const url = `/api/v1/ops/scripts/${this.AdhocDetail.id}/`
      return refreshRevisionedObject(this, this.AdhocDetail, url, data)
    }
  },
  data() {
    return {
      AdhocDetail: {},
      config: {
        getTitle(row) {
          return row['name']
        },
        url: '/api/v1/ops/scripts',
        activeMenu: 'AdhocDetail',
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'AdhocDetail'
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
