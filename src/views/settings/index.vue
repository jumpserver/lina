<template>
  <Layout />
  <SettingsDialog
    :visible="!!resolveLeave"
    :title="$t('SettingsForm.Unsaved')"
    width="420px"
    align-center
    @close="finishLeave(false)"
  >
    {{ $t('SettingsForm.LeaveMessage') }}
    <template #footer>
      <div class="settings-leave-actions">
        <el-button class="dialog-cancel-action" @click="finishLeave(false)">
          {{ $t('SettingsForm.ContinueEditing') }}
        </el-button>
        <el-button type="danger" @click="finishLeave(true)">
          {{ $t('SettingsForm.DiscardAndLeave') }}
        </el-button>
      </div>
    </template>
  </SettingsDialog>
</template>

<script>
import Layout from '@/layout'
import SettingsDialog from '@/components/Settings/SettingsDialog.vue'
import { createSettingsLeaveGuard } from '@/components/Settings/leaveGuard'
import { getRouteCacheKey } from '@/utils/vue/routeView'
import '@/components/Settings/controlStyles.scss'
import { PAGE_CONTENT_CENTERED_DEFAULT } from '@/layout/components/pageContentLayout'
import store from '@/store'
import { SETTINGS_FORM_LAYOUT_DEFAULT } from '@/components/Settings/context'

export default {
  name: 'Setting',
  routeViewShell: true,
  components: {
    Layout,
    SettingsDialog
  },
  data() {
    return {
      resolveLeave: null,
      settingsLeaveGuard: createSettingsLeaveGuard(this.confirmLeave)
    }
  },
  provide() {
    return {
      settingsLeaveGuard: this.settingsLeaveGuard,
      [PAGE_CONTENT_CENTERED_DEFAULT]: false,
      [SETTINGS_FORM_LAYOUT_DEFAULT]: 'standard'
    }
  },
  methods: {
    confirmLeave() {
      return new Promise((resolve) => {
        this.resolveLeave = resolve
      })
    },
    finishLeave(discard) {
      this.resolveLeave?.(discard)
      this.resolveLeave = null
    }
  },
  created() {
    // Enter the system org after the old layout unmounts and before settings children mount.
    store.dispatch('users/enterSettingOrg')
  },
  beforeRouteUpdate(to, from) {
    // Check the current form before the destination can deactivate it.
    if (!this.settingsLeaveGuard.hasChanges()) return
    const orgId = this.$store.getters.currentOrg?.id
    if (
      to.path !== from.path ||
      getRouteCacheKey(to, orgId) !== getRouteCacheKey(from, orgId) ||
      this.settingsLeaveGuard.changesTab(to.query, from.query)
    ) {
      return this.settingsLeaveGuard.canLeave(to)
    }
  },
  mounted() {
    this.removeDiscardHook = this.$router.afterEach(this.settingsLeaveGuard.afterNavigation)
  },
  beforeUnmount() {
    this.finishLeave(false)
    this.removeDiscardHook()
    // A successful view switch has already selected the destination organization.
    if (store.getters.currentOrg?.autoEnter) store.dispatch('users/leaveSettingOrg')
  },
  beforeRouteLeave(to) {
    return this.settingsLeaveGuard.canLeave(to)
  }
}
</script>

<style scoped>
.settings-leave-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10px 12px;
}

.settings-leave-actions .el-button + .el-button {
  margin-left: 0;
}
</style>
