<template>
  <TabPage
    v-if="tabsReady"
    v-model:active-menu="config.activeMenu"
    :submenu="config.submenu"
    :clear-query-keys-on-tab-change="assetTreeQueryKeys"
  />
</template>

<script>
import { assetTreeQueryKeys } from './components/useAssetListTree'
import { TabPage } from '@/layout/components'
import { useTabPageLoading } from '@/layout/components/TabPage/useTabPageLoading'
import { assetTabs } from '@/views/assets/menuTabs'

export default {
  name: 'Index',
  components: {
    TabPage
  },
  setup: useTabPageLoading,
  data() {
    return {
      assetTreeQueryKeys,
      config: {
        activeMenu: 'all',
        submenu: []
      }
    }
  },
  async mounted() {
    // The request interceptor reports errors. Use startup data if refreshing fails.
    const res = await this.$axios.get('/api/v1/assets/categories/').catch(() => null)
    const data = Array.isArray(res) ? res : res?.results
    const categories = Array.isArray(data) ? data : this.$store.state.assets.assetCategories
    this.config.submenu = assetTabs(this, categories)
    this.loading = false
  }
}
</script>
