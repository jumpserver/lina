<template>
  <div class="route-view-shell">
    <!-- Keyed by workspace: switching remounts the pages (and drops their cache) to reload data. -->
    <CachedRouterView v-if="loaded" :key="viewKey" />
    <div v-else v-loading="true" class="ops-workspace-loading" />
  </div>
</template>

<script>
import { markRaw } from 'vue'
import { mapGetters } from 'vuex'
import CachedRouterView from '@/layout/components/CachedRouterView.vue'
import { PAGE_HEADING_ADDON } from '@/layout/components/Page/headingAddon'
import WorkspaceSwitcher from './components/WorkspaceSwitcher.vue'

export default {
  name: 'OpsWorkspaceLayout',
  routeViewShell: true,
  components: {
    CachedRouterView
  },
  provide() {
    return { [PAGE_HEADING_ADDON]: markRaw(WorkspaceSwitcher) }
  },
  computed: {
    ...mapGetters('opsWorkspace', ['loaded', 'version', 'headerId']),
    viewKey() {
      return `${this.headerId || 'personal'}:${this.version}`
    }
  },
  created() {
    // Pages read the role when they build their actions, so wait for the workspace list.
    this.$store.dispatch('opsWorkspace/load')
  }
}
</script>

<style lang="scss" scoped>
.route-view-shell {
  height: 100%;
  min-height: 0;
  min-width: 0;
  width: 100%;

  > :deep(*) {
    height: 100%;
    min-height: 0;
    min-width: 0;
  }
}

.ops-workspace-loading {
  height: 100%;
}
</style>
