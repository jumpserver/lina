<template>
  <GenericDetailPage
    v-bind="config"
    v-model:active-menu="config.activeMenu"
    v-model:object="execution"
    :heading="heading"
  >
    <keep-alive>
      <component :is="config.activeMenu" :object="execution" />
    </keep-alive>
  </GenericDetailPage>
</template>

<script>
import { buildAutomationExecutionHeading, automationExecutionTitle } from '@/views/accounts/heading'
import { GenericDetailPage } from '@/layout/components'
import Info from './info.vue'

export default {
  name: 'ExecutionDetail',
  components: {
    GenericDetailPage,
    Info
  },
  computed: {
    heading() {
      return buildAutomationExecutionHeading(this, this.execution)
    }
  },
  data() {
    return {
      execution: { id: '' },
      config: {
        activeMenu: 'Info',
        url: '/api/v1/accounts/gather-account-executions',
        actions: {
          hasUpdate: false,
          hasDelete: false
        },
        submenu: [
          {
            title: this.$t('Basic'),
            name: 'Info'
          }
        ],
        getTitle: automationExecutionTitle
      }
    }
  }
}
</script>

<style scoped></style>
