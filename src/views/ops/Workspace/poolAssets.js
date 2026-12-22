// Assets of the current team workspace pool, with the accounts each one may use.
export const POOL_ASSETS_URL = '/api/v1/ops/workspace-pool-assets/'

export function poolAssetsUrl(action = 'execute') {
  return `${POOL_ASSETS_URL}?action=${action}`
}

// ResourceSelect props listing pool assets (`action`: execute or upload).
export function poolAssetSelectProps(t, action = 'execute') {
  return {
    url: poolAssetsUrl(action),
    resourceName: t('Assets'),
    columns: ['name', 'address', 'platform', 'accounts'],
    columnsShow: { min: ['name'], default: ['name', 'address', 'platform', 'accounts'] },
    columnsMeta: {
      name: { formatter: null },
      accounts: {
        label: t('Accounts'),
        formatter: (row) => (row.accounts || []).join(', ') || '-'
      }
    }
  }
}
