<template>
  <div class="revision-heading-actions">
    <el-button v-if="state === 'changed'" size="small" @click="$refs.actions.diff()">
      {{ $t('OpsRevision.ViewChanges') }}
    </el-button>
    <el-button
      v-if="canEdit && state !== 'published'"
      size="small"
      type="primary"
      @click="$refs.actions.publish()"
    >
      {{ $t('OpsRevision.Publish') }}
    </el-button>
    <RevisionActions
      ref="actions"
      :can-edit="canEdit"
      :kind="kind"
      :resource="resource"
      @changed="$emit('changed')"
    />
  </div>
</template>

<script>
import { revisionState } from '@/utils/jms/resourceRevisions'
import RevisionActions from './RevisionActions.vue'

// Publish and "view changes" buttons next to the title of a revisioned resource.
export default {
  name: 'RevisionHeadingActions',
  components: { RevisionActions },
  props: {
    kind: { type: String, required: true },
    resource: { type: Object, required: true },
    canEdit: { type: Boolean, default: false }
  },
  emits: ['changed'],
  computed: {
    state() {
      return revisionState(this.resource)
    }
  }
}
</script>

<style lang="scss" scoped>
.revision-heading-actions {
  display: inline-flex;
  gap: 8px;
  align-items: center;
}
</style>
