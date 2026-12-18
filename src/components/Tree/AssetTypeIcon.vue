<template>
  <TreePlatformIcon
    v-if="data.meta?.type === 'platform'"
    :src="platformIcon"
    class="x-tree__node-icon tree-type-icon"
  />
  <svg-icon v-else :icon-class="nodeIcon" class="x-tree__node-icon tree-type-icon" />
</template>

<script>
import { loadPlatformIcon } from '@/utils/jms/index'
import TreePlatformIcon from './TreePlatformIcon.vue'

// Outline counterparts of the asset list tabs, at the tree's folder size.
const categoryIcons = {
  all: 'nav-grid',
  host: 'nav-server',
  device: 'tree-network',
  database: 'nav-database',
  cloud: 'tree-cloud',
  web: 'language-globe',
  ds: 'tree-directory',
  gpt: 'nav-agent',
  custom: 'nav-box'
}

const typeIcons = {
  host: {
    linux: 'nav-terminal',
    windows: 'tree-window',
    macos: 'tree-apple',
    unix: 'nav-monitor-terminal',
    default: 'nav-monitors'
  },
  device: {
    cisco: 'tree-cisco',
    huawei: 'tree-huawei',
    h3c: 'tree-h3c',
    switch: 'nav-switch',
    router: 'nav-network',
    firewall: 'nav-shield',
    default: 'tree-ports'
  },
  database: {
    mysql: 'tree-mysql',
    mariadb: 'tree-mariadb',
    postgresql: 'tree-postgresql',
    oracle: 'tree-oracle',
    sqlserver: 'tree-sqlserver',
    db2: 'tree-db2',
    dameng: 'tree-dameng',
    oceanbase: 'tree-oceanbase',
    clickhouse: 'tree-clickhouse',
    mongodb: 'tree-mongodb',
    redis: 'tree-redis',
    default: 'tree-table'
  },
  cloud: {
    public: 'language-globe',
    private: 'nav-lock',
    k8s: 'tree-kubernetes',
    default: 'tree-layers'
  },
  web: { default: 'nav-template' },
  ds: { default: 'nav-network' }
}

export default {
  name: 'AssetTypeIcon',
  components: { TreePlatformIcon },
  props: {
    data: { type: Object, required: true },
    parentType: String,
    platform: Object
  },
  computed: {
    nodeIcon() {
      const { type, category, _type } = this.data.meta || {}
      if (type === 'category') return categoryIcons[category] || categoryIcons.custom
      // A type can be a leaf in the workbench and in filtered results.
      if (type === 'type') {
        const icons = typeIcons[category]
        return icons?.[_type] || icons?.default || 'nav-tag'
      }
      return categoryIcons.all
    },
    platformIcon() {
      const { data, platform, parentType } = this
      return loadPlatformIcon(
        platform?.name || data.title || data.name,
        platform?.type?.value || platform?.type || parentType,
        data.meta?.data?.icon_url || data.icon_url || platform?.icon_url
      )
    }
  }
}
</script>

<style scoped>
svg.x-tree__node-icon.tree-type-icon {
  display: block;
  flex: none;
  width: var(--x-tree-icon-size, 14px);
  height: var(--x-tree-icon-size, 14px);
  color: var(--el-color-primary);
}
</style>
