import orgUtil from '@/utils/jms/org'

const orgIcons = {
  global: 'language-globe',
  system: 'nav-system-org',
  default: 'nav-default-org',
  regular: 'nav-buildings'
}
const orgNameCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

export function orgType(org) {
  if (org.is_root || org.id === orgUtil.GLOBAL_ORG_ID) return 'global'
  if (org.is_system || org.id === orgUtil.SYSTEM_ORG_ID) return 'system'
  if (org.is_default || org.id === orgUtil.DEFAULT_ORG_ID) return 'default'
  return 'regular'
}

export function orgIcon(org) {
  return org ? orgIcons[orgType(org)] : orgIcons.regular
}

export function orderedOrgs(orgs, currentId) {
  const groups = { global: [], system: [], default: [], selected: [], regular: [] }
  for (const org of orgs) {
    const type = orgType(org)
    const group = type === 'regular' && org.id === currentId ? 'selected' : type
    groups[group].push(org)
  }
  groups.regular.sort((a, b) => orgNameCollator.compare(a.name, b.name))
  return [
    ...groups.global,
    ...groups.system,
    ...groups.default,
    ...groups.selected,
    ...groups.regular
  ]
}
