export const secondaryAddressTypes = ['normal', 'eip', 'vip', 'public_ip', 'private_ip', 'domain']

export function normalizeSecondaryAddressType(type) {
  return secondaryAddressTypes.includes(type) ? type : 'normal'
}

export function secondaryAddressTypeLabel(type, t) {
  switch (type) {
    case 'eip':
      return 'EIP'
    case 'vip':
      return 'VIP'
    case 'public_ip':
      return t('PublicIP')
    case 'private_ip':
      return t('PrivateIP')
    case 'domain':
      return t('AssetDomainName')
    default:
      return t('AssetNormalAddress')
  }
}

export function formatSecondaryAddresses(addresses, t) {
  return (
    Object.entries(addresses || {})
      .map(([address, type]) => `${address} (${secondaryAddressTypeLabel(type, t)})`)
      .join(', ') || '-'
  )
}
