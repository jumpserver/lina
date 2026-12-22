<template>
  <Page :title="$t('Members')">
    <WorkspaceMembers :workspace="current" :can-manage="perms.manage" @updated="reloadWorkspaces" />
  </Page>
</template>

<script>
import { mapGetters } from 'vuex'
import { Page } from '@/layout/components'
import WorkspaceMembers from './components/WorkspaceMembers.vue'

// Members of a team workspace and their roles; owners manage them.
export default {
  name: 'OpsWorkspaceMembers',
  components: { Page, WorkspaceMembers },
  computed: {
    ...mapGetters('opsWorkspace', ['current', 'perms'])
  },
  methods: {
    reloadWorkspaces() {
      return this.$store.dispatch('opsWorkspace/load', { force: true })
    }
  }
}
</script>
