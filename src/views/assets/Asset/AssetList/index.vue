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
import { assetCategoryIcons } from '@/icons/assetCategoryIcons'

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
        submenu: [
          {
            name: 'all',
            title: this.$t('All'),
            helpTip: this.$t('AssetListHelpMessage'),
            component: () => import('@/views/assets/Asset/AssetList/AllList.vue')
          },
          {
            name: 'host',
            component: () => import('@/views/assets/Asset/AssetList/HostList.vue'),
            hidden: true
          },
          {
            name: 'device',
            hidden: true,
            component: () => import('@/views/assets/Asset/AssetList/DeviceList.vue')
          },
          {
            name: 'database',
            hidden: true,
            helpTip: this.$t('DatabaseConnectivityTestHelpMessage'),
            component: () => import('@/views/assets/Asset/AssetList/DatabaseList.vue')
          },
          {
            name: 'cloud',
            hidden: true,
            component: () => import('@/views/assets/Asset/AssetList/CloudList.vue')
          },
          {
            name: 'web',
            helpTip: this.$t('WebHelpMessage'),
            hidden: true,
            component: () => import('@/views/assets/Asset/AssetList/WebList.vue')
          },
          {
            name: 'ds',
            helpTip: this.$t('DirectoryServiceHelpMessage'),
            hidden: true,
            component: () => import('@/views/assets/Asset/AssetList/DSList.vue')
          },
          {
            name: 'gpt',
            hidden: true,
            component: () => import('@/views/assets/Asset/AssetList/GPTList.vue')
          },
          {
            name: 'custom',
            title: this.$t('CustomType'),
            helpTip: () =>
              this.$store.state.assets.platforms.some((p) => p.category.value === 'custom')
                ? this.$t('CustomHelpMessage')
                : this.$t('CustomPlatformSetupHint', { platforms: this.$t('PlatformList') }),
            component: () => import('@/views/assets/Asset/AssetList/CustomList.vue')
          }
        ]
      }
    }
  },
  async mounted() {
    // The request interceptor reports errors. Use startup data if refreshing fails.
    const res = await this.$axios.get('/api/v1/assets/categories/').catch(() => null)
    const data = Array.isArray(res) ? res : res?.results
    const categories = Array.isArray(data) ? data : this.$store.state.assets.assetCategories
    const labels = new Map(categories.map(({ value, label }) => [value, label]))
    for (const item of this.config.submenu) {
      item.icon = assetCategoryIcons[item.name]
      const label = labels.get(item.name)
      if (label) {
        item.hidden = false
        item.title = label
      }
    }
    this.loading = false
  }
}
</script>
