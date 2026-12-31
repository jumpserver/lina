<template>
  <!-- A form started from a detail must not replace the mounted detail, its tabs or scroll state. -->
  <Drawer v-bind="$attrs" :component-listeners="componentListeners">
    <template v-if="$slots.default" #default><slot /></template>
  </Drawer>
  <Drawer
    v-if="drawerComponent"
    v-model:visible="drawerVisible"
    :action="action"
    :class="[action]"
    :component="drawerComponent"
    :component-key="drawerGeneration"
    :component-listeners="drawerListeners"
    :component-props="mergedDrawerProps"
    :title="drawerTitle"
    class="page-drawer"
  />
</template>

<script>
import Drawer from './index.vue'
import drawerPageMixin from './pageMixin'

export default {
  name: 'PageDrawer',
  inheritAttrs: false,
  components: { Drawer },
  mixins: [drawerPageMixin],
  props: {
    componentListeners: { type: Object, required: true }
  },
  emits: ['form-finished'],
  methods: {
    handleDetailDeleteSuccess(payload) {
      this.componentListeners['detail-delete-success'](payload)
    },
    reloadTable() {
      this.componentListeners['reload-table']()
    },
    handleDrawerSubmitSuccess(payload) {
      this.submittedGeneration = this.drawerGeneration
      this.componentListeners.submitSuccess(payload)
      this.$emit('form-finished', { action: this.action, id: this.drawerContext?.id })
    },
    onFormFinished(payload) {
      // Some editors complete via the store without forwarding submitSuccess.
      if (this.submittedGeneration !== this.drawerGeneration) {
        this.handleDrawerSubmitSuccess(payload?.row)
      }
    }
  }
}
</script>
