<template>
  <Page hide-heading>
    <WorkspaceSectionSelect
      v-if="sections.length > 1"
      :label="$t('Resource')"
      :active="activeMenu"
      :options="sections"
    />
    <keep-alive><component :is="activeMenu" v-if="activeMenu" :key="activeMenu" /></keep-alive>
  </Page>
</template>

<script>
import { defineAsyncComponent } from 'vue'
import { Page } from '@/layout/components'
import { resourceSections, resourceSection } from '../Job/sections'
import WorkspaceSectionSelect from '../Workspace/WorkspaceSectionSelect.vue'

export default {
  name: 'WorkspaceResources',
  components: {
    Page,
    WorkspaceSectionSelect,
    projects: defineAsyncComponent(() => import('./Playbook.vue')),
    inventories: defineAsyncComponent(() => import('../Inventory/InventoryList.vue')),
    variables: defineAsyncComponent(() => import('../VariableSet/VariableSetList.vue'))
  },
  computed: {
    sections() {
      return resourceSections(this)
    },
    activeMenu() {
      return resourceSection(this.$route, this.sections)
    }
  }
}
</script>
