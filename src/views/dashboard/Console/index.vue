<template>
  <Page v-if="$hasPerm('rbac.view_console')">
    <template #headingRightSide><Announcement /></template>
    <ConsoleReport :nav="false" :only-charts="true" />
  </Page>
  <Page v-else>
    <Page403 />
  </Page>
</template>

<script>
import Announcement from '@/components/Widgets/Announcement'
import Page from '@/layout/components/Page'
import Page403 from '@/views/403'
import ConsoleReport from '@/views/reports/console/index.vue'

export default {
  name: 'Dashboard',
  components: {
    Page,
    Announcement,
    Page403,
    ConsoleReport
  },
  beforeRouteLeave(_to, from) {
    const org = this.$store.getters.currentOrg
    if (org && (!org.autoEnter || !from.meta.orgIdBeforeLeave)) {
      from.meta.orgIdBeforeLeave = org.id
    }
  },
  data() {
    return {}
  }
}
</script>

<style lang="scss" scoped></style>
