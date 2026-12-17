<template>
  <Layout @keydown.right.exact="onMenuArrowRight">
    <template #before-menu="{ collapsed }">
      <SettingsSearch :collapsed="collapsed" />
    </template>
  </Layout>
</template>

<script>
import Layout from '@/layout'
import '@/components/Settings/controlStyles.scss'
import { PAGE_CONTENT_CENTERED_DEFAULT } from '@/layout/components/pageContentLayout'
import store from '@/store'
import { SETTINGS_FORM_LAYOUT_DEFAULT } from '@/components/Settings/context'
import SettingsSearch from './search/SettingsSearch.vue'

export default {
  name: 'Setting',
  routeViewShell: true,
  components: {
    Layout,
    SettingsSearch
  },
  provide() {
    return {
      [PAGE_CONTENT_CENTERED_DEFAULT]: false,
      [SETTINGS_FORM_LAYOUT_DEFAULT]: 'standard'
    }
  },
  methods: {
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
      // Use the normal click guard for unsaved forms. Once focused, the tab
      // strip handles subsequent arrow keys itself.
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
  async beforeRouteLeave() {
    await store.dispatch('users/leaveSettingOrg')
    return true
  }
}
</script>
