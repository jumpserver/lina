import { assetTabs, platformTabs } from '@/views/assets/menuTabs'
import { commandFilterTabs } from '@/views/acls/menuTabs'
import {
  accountTabs,
  backupTabs,
  changeSecretTabs,
  connectivityTabs,
  discoverTabs,
  pamTabs,
  pushTabs,
  riskTabs
} from '@/views/accounts/menuTabs'
import Integration from '@/views/accounts/Integration/index.vue'
import { commandTabs, fileTransferTabs, sessionTabs } from '@/views/audits/menuTabs'
import { jobTabs, templateTabs } from '@/views/ops/menuTabs'
import { mcpTabs } from '@/views/profile/menuTabs'
import { reportTabs } from '@/views/reports/center/menuTabs'
import { ticketTabs } from '@/views/tickets/menuTabs'
import RoleList from '@/views/users/Role/RoleList/index.vue'
import Notifications from '@/views/settings/Msg/index.vue'
import { getAuthItems } from '@/views/settings/Auth/const'
import {
  appletTabs,
  authTabs,
  chatTabs,
  featureTabs,
  securityTabs,
  storageTabs,
  taskTabs,
  terminalTabs,
  virtualAppTabs
} from '@/views/settings/menuTabs'

// Read the same definitions as the pages, without mounting their components or fetching list data.
const pages = {
  AssetList: assetTabs,
  AssetAccountList: accountTabs,
  CommandFilterACLList: commandFilterTabs,
  PamAccounts: pamTabs,
  AccountDiscoverList: discoverTabs,
  AccountPushList: pushTabs,
  AccountBackupList: backupTabs,
  AccountChangeSecretList: (vm) => (vm.$store.getters.hasValidLicense ? changeSecretTabs(vm) : []),
  AccountCheckList: (vm) => (vm.$store.getters.hasValidLicense ? riskTabs(vm) : []),
  IntegrationApplicationList: Integration.menuTabs,
  ConnectivityList: connectivityTabs,
  JobManagement: jobTabs,
  Template: templateTabs,
  SessionList: sessionTabs,
  CommandList: commandTabs,
  FtpLog: (vm) => fileTransferTabs(vm.$t),
  ProfileMCP: mcpTabs,
  RoleList: RoleList.menuTabs,
  PlatformList: platformTabs,
  ChatAISettings: chatTabs,
  Msg: Notifications.menuTabs,
  Feature: featureTabs,
  Auth(vm) {
    const enabled = vm.$store.state.settings.authMethods
    const methods = getAuthItems().map((item) => ({ ...item, enabled: !!enabled[item.authKey] }))
    return authTabs(vm.$t, methods)
  },
  Storage: storageTabs,
  TerminalSetting: terminalTabs,
  Applets: appletTabs,
  VirtualApps: virtualAppTabs,
  Security: securityTabs,
  TaskList: taskTabs,
  AuditReportCenter: (vm) => reportTabs(vm.$t),
  MyTicketList: (vm) => ticketTabs('MyTicketList', vm.$t),
  AssignedTicketList: (vm) => ticketTabs('AssignedTicketList', vm.$t)
}

export function pageTabs(name, vm) {
  return (
    pages[name]?.(vm).filter(
      (item) => !(typeof item.hidden === 'function' ? item.hidden() : item.hidden)
    ) || []
  )
}
