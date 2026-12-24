<template>
  <TabPage
    v-if="!loading"
    v-model:active-menu="config.activeMenu"
    :submenu="config.submenu"
    :clear-query-keys-on-tab-change="assetTreeQueryKeys"
  />
</template>

<script>
import { assetTreeQueryKeys } from './components/useAssetListTree'
import { TabPage } from '@/layout/components'
import { assetCategoryIcons } from '@/icons/assetCategoryIcons'

export default {
  name: 'Index',
  components: {
    TabPage
  },
  data() {
    return {
      assetTreeQueryKeys,
      loading: true,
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
  mounted() {
    const nameComponentMap = {}
    for (const item of this.config.submenu) {
      item.icon = assetCategoryIcons[item.name]
      nameComponentMap[item.name] = item
    }
    this.$axios.get('/api/v1/assets/categories/').then((res) => {
      const categories = Array.isArray(res) ? res : res?.results || []
      for (const item of categories) {
        const name = item.value
        if (!nameComponentMap[name]) {
          continue
        }
        // 如果报错，需要在上面的 submenu 中添加对应的组件
        nameComponentMap[name]['hidden'] = false
        nameComponentMap[name]['title'] = item.label
      }
      this.loading = false
    })
  }
}
</script>
