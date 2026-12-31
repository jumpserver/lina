import { hasPermission } from '@/utils/jms/permission'
import { redirectLegacyMCPSettings } from './legacy-mcp'

export function redirectLegacyFeatureSettings(to) {
  if (typeof to.query.tab === 'string' && to.query.tab.toLowerCase() === 'virtualapp') {
    if (!hasPermission('settings.change_virtualapp')) return { name: 'Forbidden', replace: true }
    return {
      path: '/settings/virtual-apps',
      query: { ...to.query, tab: 'Basic' },
      hash: to.hash,
      replace: true
    }
  }
  if (typeof to.query.tab !== 'string' || to.query.tab.toLowerCase() !== 'announcement') {
    return redirectLegacyMCPSettings(to)
  }
  if (!hasPermission('settings.change_announcement')) {
    return { name: 'Forbidden', replace: true }
  }
  return {
    path: '/settings/notification',
    query: { ...to.query, tab: 'Announcement' },
    hash: to.hash,
    replace: true
  }
}
