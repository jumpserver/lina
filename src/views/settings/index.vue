<template>
  <Layout class="settings-layout" />
</template>

<script>
import Layout from '@/layout'
import store from '@/store'

export default {
  name: 'Setting',
  routeViewShell: true,
  components: {
    Layout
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

<style lang="scss" scoped>
.settings-layout {
  --settings-content-max-width: 1360px;

  // Center only the outer page's scrolling content. Keep headings, tab bars,
  // nested pages and drawers at their existing widths and spacing.
  :deep(.page:not(.tab-page, .drawer, .page .page) > .page-content),
  :deep(
    .page.tab-page:not(.drawer, .page .page) > .page-content > .tab-page-wrapper > .tab-page-content
  ) {
    padding-inline: max(
      var(--page-inline-padding, 20px),
      calc((100% - var(--settings-content-max-width)) / 2)
    );
  }
}
</style>
