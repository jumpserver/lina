<template>
  <Page v-if="$hasPerm('rbac.view_audit')">
    <template #headingRightSide><Announcement /></template>
    <AuditReport :only-charts="true" :nav="false" />
  </Page>
  <Page v-else>
    <Page403 />
  </Page>
</template>

<script>
import Announcement from '@/components/Widgets/Announcement'
import Page from '@/layout/components/Page'
import Page403 from '@/views/403'
import AuditReport from '@/views/reports/audits/Dashboard.vue'
import { scopedLocalStorage as localStorage } from '@/utils/storage'

export default {
  components: {
    Page,
    Announcement,
    Page403,
    AuditReport
  },
  data() {
    return {
      days: localStorage.getItem('dashboardDays') || '7'
    }
  },
  methods: {
    onChange(val) {
      this.days = val
      localStorage.setItem('dashboardDays', val)
    }
  }
}
</script>
