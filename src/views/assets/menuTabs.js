import { assetCategoryIcons } from '@/icons/assetCategoryIcons'

export function assetTabs({ $t, $store }, categories = $store.state.assets.assetCategories) {
  const tabs = [
    {
      name: 'all',
      title: $t('All'),
      helpTip: $t('AssetListHelpMessage'),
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
      helpTip: $t('DatabaseConnectivityTestHelpMessage'),
      component: () => import('@/views/assets/Asset/AssetList/DatabaseList.vue')
    },
    {
      name: 'cloud',
      hidden: true,
      component: () => import('@/views/assets/Asset/AssetList/CloudList.vue')
    },
    {
      name: 'web',
      helpTip: $t('WebHelpMessage'),
      hidden: true,
      component: () => import('@/views/assets/Asset/AssetList/WebList.vue')
    },
    {
      name: 'ds',
      helpTip: $t('DirectoryServiceHelpMessage'),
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
      title: $t('CustomType'),
      helpTip: () =>
        $store.state.assets.platforms.some((p) => p.category.value === 'custom')
          ? $t('CustomHelpMessage')
          : $t('CustomPlatformSetupHint', { platforms: $t('PlatformList') }),
      component: () => import('@/views/assets/Asset/AssetList/CustomList.vue')
    }
  ]
  const labels = new Map(categories.map(({ value, label }) => [value, label]))
  for (const item of tabs) {
    item.icon = assetCategoryIcons[item.name]
    const label = labels.get(item.name)
    if (label) {
      item.hidden = false
      item.title = label
    }
  }
  return tabs
}

export function platformTabs({ $t, $store }) {
  const categories = [...$store.state.assets.assetCategories]
  // The API omits custom until the first custom platform is installed.
  if (!categories.some((item) => item.value === 'custom')) {
    categories.push({ value: 'custom', label: $t('CustomType') })
  }
  return categories.map(({ value, label, types }) => ({
    name: value,
    title: label,
    icon: assetCategoryIcons[value] || 'nav-shapes',
    helpTip:
      value === 'custom' && !types?.length
        ? $t('CustomPlatformSetupHint', { platforms: $t('PlatformList') })
        : ''
  }))
}
