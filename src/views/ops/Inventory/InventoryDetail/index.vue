<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="object"
    :heading="heading"
  >
    <template #headingRightSide>
      <RevisionHeadingActions
        :can-edit="canEditRevisions"
        :resource="object"
        kind="inventory"
        @changed="reloadObject"
      />
    </template>
    <keep-alive>
      <component :is="config.activeMenu" :object="object" @changed="reloadObject" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { GenericDetailPage } from '@/layout/components'
import { recordHeading } from '@/layout/components/GenericDetailPage/heading'
import { deleteFrom } from '@/views/ops/Binding/deleteGuard'
import { revisionBadge, revisionMeta } from '@/views/ops/heading'
import RevisionHeadingActions from '@/views/ops/Revision/RevisionHeadingActions.vue'
import Revisions from '@/views/ops/Revision/Revisions.vue'
import { refreshRevisionedObject } from '@/views/ops/Revision/refresh'
import InventoryInfo from './InventoryInfo.vue'
import InventoryTargetsTab from './InventoryTargetsTab.vue'

export default {
  components: {
    GenericDetailPage,
    InventoryInfo,
    InventoryTargetsTab,
    RevisionHeadingActions,
    Revisions
  },
  provide() {
    return {
      opsRevisionKind: 'inventory',
      opsRevisionCanEdit: () => this.canEditRevisions,
      opsReloadObject: () => this.reloadObject()
    }
  },
  data() {
    const canEdit = this.$store.getters['opsWorkspace/perms'].edit
    return {
      object: {},
      config: {
        getTitle: (row) => row.name,
        url: '/api/v1/ops/inventories',
        activeMenu: 'InventoryInfo',
        submenu: [
          { title: this.$t('Basic'), name: 'InventoryInfo' },
          { title: this.$t('OpsInventory.ExecutionTargets'), name: 'InventoryTargetsTab' },
          { title: this.$t('OpsRevision.Versions'), name: 'Revisions' }
        ],
        actions: {
          canUpdate: () => this.canEditRevisions,
          updateRoute: 'InventoryUpdate',
          canDelete: canEdit && this.$hasPerm('ops.delete_inventory'),
          // Inventories templates use cannot be deleted: list the templates.
          deleteCallback: deleteFrom(this, 'inventories')
        }
      }
    }
  },
  computed: {
    canEditRevisions() {
      return this.$store.getters['opsWorkspace/perms'].edit && this.$hasPerm('ops.change_inventory')
    },
    heading() {
      const object = this.object
      return recordHeading(
        [
          revisionMeta(this, object),
          { key: 'creator', text: object.created_by },
          object.summary && {
            key: 'groups',
            text: this.$t('OpsInventory.GroupsCount', { count: object.summary.groups || 0 })
          }
        ],
        [revisionBadge(this, object)]
      )
    }
  },
  methods: {
    // The draft changed (or was published): refresh the heading and tabs.
    reloadObject(data) {
      if (!this.object.id) return
      return refreshRevisionedObject(
        this,
        this.object,
        `/api/v1/ops/inventories/${this.object.id}/`,
        data
      )
    }
  }
}
</script>
