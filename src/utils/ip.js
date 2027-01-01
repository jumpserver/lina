function parseIPv4(value) {
  const parts = value.split('.')
  if (
    parts.length !== 4 ||
    parts.some(
      (part) =>
        !part ||
        part.length > 3 ||
        /[^0-9]/.test(part) ||
        (part.length > 1 && part.startsWith('0')) ||
        Number(part) > 255
    )
  ) {
    return null
  }
  return parts.reduce((address, part) => (address << 8n) | BigInt(part), 0n)
}

function parseAddress(value) {
  if (!value.includes(':')) {
    const address = parseIPv4(value)
    return address === null ? null : { address, bits: 32 }
  }
  if (value.includes('/')) return null

  // Python ipaddress accepts a non-empty IPv6 scope ID, including interface names.
  const scopedParts = value.split('%')
  if (scopedParts.length > 2 || (scopedParts.length === 2 && !scopedParts[1])) return null
  let address = scopedParts[0]
  if (address.includes('.')) {
    const separator = address.lastIndexOf(':')
    const embedded = parseIPv4(address.slice(separator + 1))
    if (embedded === null) return null
    address = `${address.slice(0, separator + 1)}${(embedded >> 16n).toString(16)}:${(embedded & 65535n).toString(16)}`
  }

  const halves = address.split('::')
  if (halves.length > 2) return null
  const left = halves[0] ? halves[0].split(':') : []
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : []
  const count = left.length + right.length
  if (halves.length === 2 ? count >= 8 : count !== 8) return null
  if ([...left, ...right].some((part) => !part || part.length > 4 || /[^0-9a-f]/i.test(part))) {
    return null
  }
  const words = [...left, ...Array(8 - count).fill('0'), ...right]
  return {
    address: words.reduce((result, part) => (result << 16n) | BigInt(`0x${part}`), 0n),
    bits: 128
  }
}

export function isValidIPAddress(value, protocol = 'both') {
  if (typeof value !== 'string' || value.includes('%')) return false
  const address = parseAddress(value.trim())
  if (!address) return false
  const family = protocol.toLowerCase()
  return family === 'both' || family === (address.bits === 32 ? 'ipv4' : 'ipv6')
}

export function getAssetAddressKey(value) {
  if (typeof value !== 'string') return null
  const address = value.trim()
  if (!address || address.includes('%')) return null
  const parsed = parseAddress(address)
  if (parsed) return JSON.stringify(addressKey(address, parsed))

  // Use the same hostname rules as Core, including internal names and IDNs.
  if (/^[0-9.]+$/.test(address) || /[\s/:@?#\\]/.test(address)) return null
  let hostname = address.toLowerCase()
  if (/[^\x00-\x7f]/.test(hostname)) {
    try {
      hostname = new URL(`http://${hostname}.invalid`).hostname.slice(0, -8)
    } catch {
      return null
    }
  }
  const validLabel = /^(?!-)[a-z0-9_-]{1,63}(?<!-)$/
  if (hostname.length > 253 || !hostname.split('.').every((label) => validLabel.test(label))) {
    return null
  }
  return hostname
}

function parsePrefix(value, bits) {
  if (value && !/[^0-9]/.test(value)) {
    const prefix = Number(value)
    return prefix <= bits ? prefix : null
  }
  if (bits !== 32) return null
  const mask = parseIPv4(value)
  if (mask === null) return null
  // IPv4Network accepts both contiguous subnet masks and their inverse host masks.
  for (const candidate of [mask, mask ^ 0xffffffffn]) {
    const binary = candidate.toString(2).padStart(32, '0')
    if (/^1*0*$/.test(binary)) return binary.indexOf('0') === -1 ? 32 : binary.indexOf('0')
  }
  return null
}

export function isValidIPNetwork(value, { strict = true } = {}) {
  const parts = value.split('/')
  if (parts.length !== 2) return false
  const address = parseAddress(parts[0])
  if (!address) return false
  const prefix = parsePrefix(parts[1], address.bits)
  if (prefix === null) return false
  // SSH CA accepts host bits in a CIDR. IP rules require a network address.
  if (!strict) return true
  const hostMask = (1n << BigInt(address.bits - prefix)) - 1n
  return (address.address & hostMask) === 0n
}

/** Match Core's ip_group_child_validator after the editor/CharField trims whitespace. */
export function isValidIPRule(value) {
  if (typeof value !== 'string') return false
  const rule = value.trim()
  if (!rule) return false
  if (rule === '*' || parseAddress(rule) || isValidIPNetwork(rule)) return true
  const endpoints = rule.split('-')
  // Core accepts reversed and mixed-family ranges; do not impose another policy here.
  return endpoints.length === 2 && endpoints.every((endpoint) => parseAddress(endpoint) !== null)
}

function addressKey(value, parsed) {
  return [parsed.bits, parsed.address.toString(16), value.split('%')[1] || '']
}

/** Compare equivalent spellings without conflating distinct rule types or overlapping ranges. */
export function getIPRuleKey(value) {
  const rule = typeof value === 'string' ? value.trim() : String(value ?? '').trim()
  if (!rule || rule === '*') return rule
  const address = parseAddress(rule)
  if (address) return JSON.stringify(['address', ...addressKey(rule, address)])
  if (isValidIPNetwork(rule)) {
    const [base, prefix] = rule.split('/')
    const network = parseAddress(base)
    return JSON.stringify([
      'network',
      ...addressKey(base, network),
      parsePrefix(prefix, network.bits)
    ])
  }
  const endpoints = rule.split('-')
  if (endpoints.length === 2) {
    const addresses = endpoints.map(parseAddress)
    if (addresses.every((endpoint) => endpoint !== null)) {
      return JSON.stringify([
        'range',
        ...endpoints.map((endpoint, index) => addressKey(endpoint, addresses[index]))
      ])
    }
  }
  return rule
}
