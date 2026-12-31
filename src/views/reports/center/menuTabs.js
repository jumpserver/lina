import { hasPermission } from '@/utils/jms/permission'
import { reportPermissions } from './permissions'

export function reportTabs(t, themes) {
  const tabs = [
    { name: 'audit', icon: 'nav-audit', title: t('ComprehensiveAuditReportMenu') },
    { name: 'activity', icon: 'nav-activity', title: t('OperationsActivityReportMenu') },
    { name: 'security', icon: 'nav-shield-alert', title: t('SecurityEventReportMenu') },
    { name: 'inventory', icon: 'nav-monitors', title: t('AssetAccountOverviewMenu') },
    { name: 'account', icon: 'nav-key', title: t('AccountOperationsReportMenu') }
  ]
  if (!themes) return tabs.filter(({ name }) => hasPermission(reportPermissions(name)))

  // The server decides which themes can be generated and their order.
  return themes.map(
    ({ key, title }) =>
      tabs.find((tab) => tab.name === key) || { name: key, icon: 'nav-report', title }
  )
}
