<template>
  <Layout @keydown.right.exact="onMenuArrowRight" />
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
    },
    async onMenuArrowRight(event) {
      if (event.defaultPrevented || event.isComposing) return
      const link = event.target.closest('.left-menu a')
      if (link?.hash !== `#${this.$route.path}`) return

      const nav = event.currentTarget.querySelector('.app-main .tab-page-submenu .page-submenu')
      if (!nav) return
      const tabs = [...nav.querySelectorAll('[role="tab"]:not(.is-disabled)')]
      const active = tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true')
      if (tabs.length < 2 || active < 0) return

      event.preventDefault()
      // Once focused, the tab strip handles subsequent arrow keys itself.
      const next = tabs[(active + 1) % tabs.length]
      next.click()
      await this.$nextTick()
      if (next.getAttribute('aria-selected') === 'true') next.focus({ preventScroll: true })
    }
  },
  async beforeRouteEnter() {
    await store.dispatch('users/enterSettingOrg')
    return true
  },
  beforeRouteUpdate(to, from) {
    // Ask before a destination's enter guard can switch organizations and
    // deactivate the form that owns the unsaved changes.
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
  },
  async beforeRouteLeave(to) {
    if (!(await this.settingsLeaveGuard.canLeave(to))) return false
    await store.dispatch('users/leaveSettingOrg')
    return true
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
