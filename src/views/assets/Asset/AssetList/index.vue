<template>
  <TabPage
    v-if="!loading"
    v-model:active-menu="config.activeMenu"
    :submenu="config.submenu"
    style="--tab-page-icon-size: 16px"
    @tab-click="handleTabClick"
  />
</template>

<script>
import { TabPage } from '@/layout/components'
import { assetCategoryIcons } from '@/icons/assetCategoryIcons'
import * as _ from 'lodash-es'

export default {
  name: 'Index',
  components: {
    TabPage
  },
  data() {
    return {
      loading: true,
      config: {
        activeMenu: 'all',
        submenu: [
          {
            name: 'all',
            title: this.$t('All'),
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
            component: () => import('@/views/assets/Asset/AssetList/DatabaseList.vue')
          },
          {
            name: 'cloud',
            hidden: true,
            component: () => import('@/views/assets/Asset/AssetList/CloudList.vue')
          },
          {
            name: 'web',
            hidden: true,
            component: () => import('@/views/assets/Asset/AssetList/WebList.vue')
          },
          {
            name: 'ds',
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
  },
  methods: {
    handleTabClick(tab) {
      // 这样不行，会闪
      // const query = _.cloneDeep(this.$route.query)
      // const newQuery = {
      //   ...query,
      //   tab: tab.name
      // }
      // this.$nextTick(() => {
      //   this.$router.replace({ query: newQuery })
      // })
    }
  }
}
</script>
