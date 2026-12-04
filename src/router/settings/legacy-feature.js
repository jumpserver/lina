import { hasPermission } from '@/utils/jms/permission'
import { redirectLegacyMCPSettings } from './legacy-mcp'

export function redirectLegacyFeatureSettings(to) {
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
