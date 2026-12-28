<template>
  <component :is="legacy ? 'ScriptEditor' : 'FileEditor'" :drawer-context="drawerContext" />
</template>

<script>
import { defineAsyncComponent } from 'vue'

export default {
  components: {
    ScriptEditor: defineAsyncComponent(() => import('./Adhoc/AdhocUpdateCreate.vue')),
    FileEditor: defineAsyncComponent(() => import('./Playbook/PlaybookCreateUpdate.vue'))
  },
  props: { drawerContext: { type: Object, required: true } },
  computed: {
    legacy() {
      const { row, action, routeName } = this.drawerContext
      if (action === 'create') return !this.$hasPerm('ops.add_project')
      return row.model === 'script' || routeName === 'AdhocUpdate' || Boolean(row.module)
    }
  }
}
</script>
