export const auditReportPermissions = {
  audit: 'rbac.view_auditreport',
  activity: 'rbac.view_activityreport',
  security: 'rbac.view_securityreport',
  inventory: 'rbac.view_inventoryreport',
  account: 'rbac.view_accountreport'
}

export const anyAuditReportPermission = Object.values(auditReportPermissions).join(' | ')

// Match can_view_theme in reports/audit_contract.py: at least one source must be readable.
const security = ['terminal.view_command', 'audits.view_userloginlog', 'audits.view_operatelog']
const activity = [...security, 'terminal.view_session', 'audits.view_ftplog']
const inventory = [
  'rbac.view_assetstatisticsreport',
  'rbac.view_accountstatisticsreport',
  'accounts.view_accountrisk'
]
const account = [
  'rbac.view_accountautomationreport',
  'audits.view_passwordchangelog',
  'accounts.view_accountrisk'
]
const sources = {
  audit: [...new Set([...activity, ...inventory, ...account])],
  activity,
  security,
  inventory,
  account
}

export function reportPermissions(theme) {
  return ['rbac.view_audit', auditReportPermissions[theme], sources[theme].join(' | ')]
}
