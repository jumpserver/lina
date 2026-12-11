<template>
  <Page>
    <div v-if="$hasPerm('rbac.view_console')">
      <Announcement />
      <ConsoleReport :nav="false" :only-charts="true" />
    </div>
    <Page403 v-else />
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
