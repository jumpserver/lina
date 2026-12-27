export const assetCategoryIcons = {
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

// List metadata can name a type without its parent category.
export function assetTypeIcon(type, category) {
  if (category) {
    const icons = typeIcons[category]
    return icons?.[type] || icons?.default
  }
  return Object.values(typeIcons).find((icons) => Object.hasOwn(icons, type))?.[type]
}
