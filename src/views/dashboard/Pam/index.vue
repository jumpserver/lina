<template>
  <Page v-if="$hasPerm('rbac.view_pam')">
    <template #headingRightSide><Announcement /></template>
    <PamReport :nav="false" :only-charts="true" />
  </Page>
  <Page v-else>
    <Page403 />
  </Page>
</template>

<script>
import Page from '@/layout/components/Page'
import Announcement from '@/components/Widgets/Announcement'
import Page403 from '@/views/403'
import PamReport from '@/views/reports/pam/Dashboard/index.vue'

export default {
  name: 'Dashboard',
  components: {
    Page,
    Page403,
    Announcement,
    PamReport
  },
  data() {
    return {
      url: '/api/v1/accounts/pam-dashboard/?total_count_type_to_accounts=1'
    }
  }
}
</script>

<style lang="scss" scoped></style>
