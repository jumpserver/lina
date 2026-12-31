export const extraAddressTypes = ['normal', 'eip', 'vip', 'public_ip', 'private_ip', 'domain']

export function normalizeExtraAddressType(type) {
  return extraAddressTypes.includes(type) ? type : 'normal'
}

export function extraAddressTypeLabel(type, t) {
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

export function formatExtraAddresses(addresses, t) {
  return (
    Object.entries(addresses || {})
      .map(([address, type]) => `${address} (${extraAddressTypeLabel(type, t)})`)
      .join(', ') || '-'
  )
}
