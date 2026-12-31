import { assetCategoryIcons, assetTypeIcon } from '@/icons/assetCategoryIcons'
import { tabIcon } from '@/layout/components/TabPage/tabIcons'
import { getAuthLogo } from '@/utils/assets'
import { fieldKey, isChoice, positiveKey } from './fields'

// Use API names, never translated labels. Keep role, login and credential
// icons consistent with the corresponding JumpServer tabs.
const icons = {
  // Identity, people and organizations
  id: 'search-number',
  name: 'tree-name',
  title: 'tree-name',
  alias: 'tree-name',
  codename: 'search-code',
  user: 'nav-user',
  users: 'nav-user',
  username: 'nav-user',
  usergroup: 'nav-user-group',
  user_group: 'nav-user-group',
  user_groups: 'nav-user-group',
  group: 'nav-user-group',
  groups: 'nav-user-group',
  ungrouped_users: 'nav-user-group',
  creator: 'nav-user',
  operator: 'nav-user',
  change_by: 'nav-user',
  joiner: 'nav-user',
  applicant: 'nav-user',
  applicant_username_name: 'nav-user',
  beneficiary: 'nav-user',
  assignees: 'nav-user-check',
  processed_by: 'nav-user-check',
  cc_users: 'nav-user-group',
  only_mine: 'nav-user',
  email: 'nav-mail',
  org: 'nav-buildings',
  organization: 'nav-buildings',
  role: tabIcon('SysRoleList'),
  system_role: tabIcon('SysRoleList'),
  system_roles: tabIcon('SysRoleList'),
  org_role: tabIcon('OrgRoleList'),
  org_roles: tabIcon('OrgRoleList'),

  // A state describes the record itself, even when the record is not a user.
  enabled: 'action-power',
  is_active: 'action-power',
  is_valid: 'action-activate',
  is_effective: 'nav-shield',
  is_expired: 'nav-clock',
  expired_time: 'nav-clock',
  is_finished: 'action-stop-circle',
  is_success: 'action-activate',
  is_default: 'action-star',
  is_alive: 'nav-signal',
  archived: 'nav-archive',
  builtin: 'nav-box',
  state: 'nav-activity',
  status: 'nav-activity',
  result: 'nav-clipboard',
  has_read: 'nav-mail',
  source: 'search-source',
  create_method: 'search-source',
  category: 'nav-grid',
  type: 'nav-shapes',
  type_not: 'nav-shapes',
  scope: 'tree-layers',
  risk: 'nav-shield-alert',
  risk_level: 'nav-shield-alert',

  // Access, authentication and credentials
  assetpermission: 'nav-shield',
  permission: 'nav-shield',
  all: 'tree-shield-inherited',
  include_inherited: 'tree-shield-inherited',
  no_valid_permission: 'nav-shield-alert',
  is_no_resource: 'nav-shield-alert',
  from_ticket: 'nav-ticket',
  login_from: 'nav-user-login',
  backend: 'nav-user-login',
  user_agent: 'nav-monitor',
  mfa: 'search-mfa',
  mfa_level: 'search-mfa',
  mfa_enabled: 'search-mfa',
  face_online_enabled: 'search-face',
  face_verify_enabled: 'search-face',
  ukey_sn: tabIcon('UKey'),
  is_locked: 'nav-lock',
  is_login_blocked: 'nav-lock',
  is_password_expired: 'nav-lock-clock',
  is_first_login: 'nav-user-login',
  is_never_login: 'nav-user-login',
  is_long_time_no_login: 'nav-user-login',
  no_login_days: 'nav-user-login',
  long_time_no_login: 'nav-user-login',
  account: tabIcon('AssetPermissionAccount'),
  accounttemplate: 'nav-key-list',
  accounts: tabIcon('AssetPermissionAccount'),
  privileged: 'nav-award',
  credential: 'nav-key',
  credential_key: 'nav-key',
  secret_type: 'nav-key',
  secret_strategy: 'nav-lock',
  has_secret: 'nav-key',
  secret_reset: 'nav-key-reset',
  rotation: 'nav-key-reset',
  change_secret_enabled: 'nav-key-reset',
  gather_accounts_enabled: 'nav-key-search',
  push_account_enabled: 'nav-send',
  verify_account_enabled: 'nav-signal',
  long_time_no_change_secret: 'nav-lock-clock',
  long_time_no_verified: 'nav-clock',
  latest_discovery: 'nav-key-search',
  latest_accessed: 'nav-user-login',
  latest_updated: 'action-edit',
  latest_secret_changed: 'nav-key-reset',
  latest_secret_change_failed: 'nav-shield-alert',
  follow_template: 'nav-template',

  // Assets, applications and network
  asset: tabIcon('AssetList'),
  assets: tabIcon('AssetList'),
  relevant_asset: tabIcon('AssetList'),
  host: tabIcon('AppletHosts'),
  platform: 'nav-box',
  node: 'nav-nodes',
  nodes: 'nav-nodes',
  city: 'nav-map-pin',
  region: 'nav-map-pin',
  zone: 'nav-map-pin',
  cidrs: 'nav-network',
  gateway: tabIcon('GatewayList'),
  is_gateway: tabIcon('GatewayList'),
  gateway_enabled: tabIcon('GatewayList'),
  ping_enabled: 'nav-signal',
  gather_facts_enabled: 'nav-clipboard',
  not_accessed_in_three_months: 'nav-history',
  connectivity: 'nav-signal',
  protocol: 'nav-plug',
  protocols: 'nav-plug',
  port: 'tree-ports',
  methods: 'nav-monitor',
  client: 'nav-monitor',
  instance: 'nav-server',
  external: 'tree-cloud',
  app: tabIcon('VirtualApp'),
  app_label: 'nav-plugin',
  model: 'nav-box',
  applet: tabIcon('Applets'),
  application: tabIcon('application'),
  applications: tabIcon('application'),
  integrationapplication: tabIcon('application'),
  integrationapplications: tabIcon('application'),
  service: 'nav-grid',
  provider: tabIcon('AppProvider'),
  publication: 'nav-send',
  webhook: 'nav-plug',
  resource: 'nav-box',
  resource_type: 'nav-shapes',
  res: 'nav-box',
  res_type: 'nav-shapes',

  // Sessions, jobs, tickets and audit
  session: 'nav-monitor-terminal',
  sharing: 'nav-user-group',
  terminal: 'nav-monitor-terminal',
  load: 'nav-activity',
  real: 'nav-database',
  command: 'nav-terminal',
  input: 'nav-terminal',
  relevant_command: 'nav-terminal',
  command_filters: 'nav-command-filter',
  job: 'nav-tasks',
  job_type: 'nav-shapes',
  task: tabIcon('TaskList'),
  execution: 'nav-history',
  automation: tabIcon('Automation'),
  backup_type: 'nav-archive',
  crontab: 'nav-calendar',
  days: 'nav-calendar',
  date_joined: 'nav-calendar',
  date_left: 'nav-calendar',
  interval: 'nav-clock',
  is_periodic: 'list-refresh',
  is_periodic_display: 'list-refresh',
  trigger: 'nav-bolt',
  ticket: 'nav-ticket',
  serial_num: 'search-number',
  origin: 'search-source',
  node_instance_instance: 'nav-workflow',
  notice_enabled: 'nav-bell',
  reason_enabled: 'nav-message',
  review_enabled: 'nav-clipboard',
  event: 'nav-bell',
  event_type: 'nav-bell',
  action: 'nav-bolt',
  operate: 'nav-bolt',
  operation: 'nav-bolt',
  operations: 'nav-bolt',
  version: 'tree-layers',
  revision: 'nav-history',

  // Text, labels and files
  label: 'nav-tag',
  labels: 'nav-tag',
  label_name: 'tree-label-key',
  label_value: 'tree-label-value',
  key: 'tree-label-key',
  value: 'tree-label-value',
  comment: 'nav-message',
  user_comment: 'nav-message',
  content: 'nav-log',
  args: 'search-code',
  material: 'nav-log',
  summary: 'nav-report',
  template: 'nav-template',
  folder: 'nav-folder',
  filename: 'nav-log',
  format: 'search-code',
  module: 'nav-plugin',
  mode: 'nav-sliders',
  ignore_case: 'search-case'
}

export function fieldIcon(field) {
  if (field.tree) return 'nav-nodes'
  if (field.displayName === 'address') return 'nav-link'
  if (field.displayName === 'comment') return 'nav-message'
  if (field.value === 'name__startswith') return 'search-prefix'
  // Normalize both Django relation paths and flat filter aliases. An
  // address is a link even when it belongs to another resource.
  const key = positiveKey(fieldKey(field.value))
    .replace(/__|\./g, '_')
    .replace(/([a-z])([A-Z])/g, '$1_$2')
    .toLowerCase()
  if (/(^|_)(address|addresses|addr|ip|ipv4|ipv6|url)(_|$)/.test(key)) return 'nav-link'
  if (field.listUrl?.includes('/assets/nodes/') && ['key', 'value'].includes(key)) {
    return 'nav-nodes'
  }
  if (key === 'key' && /\/(?:application-)?credentials\//.test(field.listUrl)) return 'nav-key'
  if (key === 'name' && /\/rbac\/(?:system-|org-)?roles\//.test(field.listUrl)) {
    return tabIcon(field.listUrl.includes('/org-roles/') ? 'OrgRoleList' : 'SysRoleList')
  }
  if (key === 'name' && field.listUrl?.includes('/ops/tasks/')) return tabIcon('TaskList')
  if (
    (field.context === 'cloud' || field.listUrl?.includes('/xpack/cloud/')) &&
    ['account', 'provider'].includes(key)
  ) {
    return tabIcon('CloudAccountList')
  }
  if (field.context === 'permittedAssets' && key === 'user_name') return 'tree-name'
  if (field.context === 'login' && key === 'type') return 'nav-user-login'
  if (Object.hasOwn(icons, key)) return icons[key]
  const resource = key.replace(/_(id|ids|uuid|name|username|display_name|display)$/, '')
  if (Object.hasOwn(icons, resource)) return icons[resource]
  if (field.isBooleanChoice || field.type === 'boolean') return 'search-toggle'
  if (['date', 'datetime'].includes(field.type)) return 'nav-calendar'
  if (field.type === 'time') return 'nav-clock'
  if (field.type === 'email') return 'nav-mail'
  if (['integer', 'number', 'uuid'].includes(field.type)) return 'search-number'
  return isChoice(field) ? 'search-choice' : 'tree-name'
}

// Resolve a choice by its field and stable value, never by the localized text.
// Use the same authentication logos as the settings page, including providers
// that are disabled now but still appear in existing user records.
export function choiceLogo(field, value) {
  const key = positiveKey(fieldKey(field.value))
  if (!['source', 'backend', 'format'].includes(key)) return
  const provider = String(value).toLowerCase()
  if (key === 'format' && !['wecom', 'slack', 'lark', 'feishu', 'dingtalk'].includes(provider)) {
    return
  }
  const aliases = {
    openid: 'oidc',
    'ldap/ad': 'ldap',
    'ldap/ad (ha)': 'ldap_ha',
    'custom sso': 'custom'
  }
  const name = Object.hasOwn(aliases, provider) ? aliases[provider] : provider
  return getAuthLogo(name)
}

const jobIcons = { adhoc: 'nav-terminal', playbook: 'nav-tasks', upload_file: 'action-upload' }
const operationIcons = {
  create: 'action-add',
  update: 'action-edit',
  delete: 'action-delete',
  view: 'action-view',
  download: 'action-download',
  upload: 'action-upload',
  export: 'action-output',
  mkdir: 'tree-folder-add',
  rmdir: 'nav-folder',
  rename: 'action-edit',
  rename_dir: 'nav-folder',
  symlink: 'nav-link',
  login: 'nav-user-login',
  connect: 'action-connect',
  change_password: 'nav-key-reset',
  accept: 'action-activate',
  approve: 'action-activate',
  review: 'nav-clipboard',
  reject: 'search-invalid',
  fail: 'search-invalid',
  close: 'action-close',
  finished: 'action-stop-circle',
  notice: 'nav-bell',
  skip: 'action-skip',
  conflict: 'nav-shield-alert',
  nochange: 'action-minus',
  release: 'action-unlock',
  stale: 'nav-clock'
}
const statusIcons = {
  success: 'action-activate',
  approved: 'action-activate',
  ready: 'action-activate',
  active: 'action-power',
  enabled: 'action-power',
  disabled: 'action-disable',
  closed: 'nav-archive',
  pending: 'nav-clock',
  queued: 'nav-clock',
  received: 'nav-clock',
  awaiting_approval: 'nav-clipboard',
  running: 'action-play',
  started: 'action-play',
  retry: 'action-retry',
  processing: 'list-refresh',
  failure: 'search-invalid',
  failed: 'search-invalid',
  error: 'nav-shield-alert',
  conflict: 'nav-shield-alert',
  rejected: 'search-invalid',
  expired: 'nav-lock-clock',
  canceled: 'action-stop-circle',
  revoked: 'action-stop-circle',
  timeout: 'nav-clock',
  archived: 'nav-archive',
  released: 'action-unlock',
  idle: 'action-pause',
  open: 'nav-clipboard',
  recovery_required: 'action-restore',
  changing_secret: 'nav-key-reset',
  change_failed: 'nav-shield-alert',
  ready_for_change: 'nav-key-reset',
  stale: 'nav-clock',
  unverified: 'nav-help',
  waiting_revert: 'action-restore',
  waiting_switch: 'nav-switch'
}

// Numeric status codes are local to a resource. For example, zero can mean
// failed login, pending review, or an instance that has not synced yet.
function numericStatusIcon(field, code) {
  const url = field.listUrl || ''
  if (field.context === 'login' || url.includes('login-logs/')) {
    return ['search-invalid', 'action-activate'][code]
  }
  if (/\/(account-risks|gathered-accounts)\//.test(url)) {
    return ['nav-clock', 'action-activate', 'action-skip'][code]
  }
  if (url.includes('/xpack/cloud/')) {
    return url.endsWith('/history/')
      ? [
          'search-invalid',
          'action-activate',
          'nav-clock',
          'action-play',
          'nav-shield-alert',
          'action-stop-circle',
          'nav-lock-clock'
        ][code]
      : ['action-minus', 'list-refresh', 'action-activate', 'action-unlock'][code]
  }
}

export const mfaLevelIcons = { 0: 'action-remove', 1: 'action-activate', 2: 'nav-shield' }

const choiceIcons = {
  source: {
    collected: tabIcon('AccountDiscoverList'),
    template: 'nav-template'
  },
  backend: {
    password: 'nav-lock',
    'temporary password': 'nav-lock-clock',
    'ssh key': tabIcon('ssh_keys'),
    'authentication token': 'nav-token',
    sso: 'nav-user-login'
  },
  mfa: { 0: 'action-disable', 1: 'action-activate', 2: 'action-minus' },
  mfa_level: { ...mfaLevelIcons, 0: 'action-disable' },
  category: { ...assetCategoryIcons, agent: 'nav-agent', user: 'nav-user' },
  scope: {
    system: 'nav-system-org',
    org: 'nav-buildings',
    private: 'nav-lock',
    public: 'language-globe'
  },
  action: operationIcons,
  operate: operationIcons,
  operations: operationIcons,
  job_type: jobIcons,
  origin: { manual: 'nav-user', system: 'list-settings' },
  trigger: { manual: 'action-play', timing: 'nav-clock' },
  mode: { alternating_rotation: 'nav-key-reset', subscription: 'nav-bell' },
  backup_type: { email: 'nav-mail', object_storage: 'nav-server' },
  create_method: { blank: 'nav-log', vcs: 'nav-link' },
  protocol: {
    ssh: 'nav-terminal',
    telnet: 'nav-terminal',
    sftp: 'nav-transfer',
    rdp: 'nav-monitor',
    http: 'language-globe',
    vnc: 'nav-monitor',
    svnc: 'nav-monitor',
    ldap: 'tree-directory',
    chatgpt: 'nav-agent'
  },
  type: {
    ...jobIcons,
    w: 'language-globe',
    t: 'nav-terminal',
    u: 'nav-help',
    agent: 'nav-agent',
    sdk: 'search-code',
    ping: tabIcon('AssetList'),
    verify_account: tabIcon('AssetPermissionAccount'),
    command: 'nav-terminal',
    regex: 'search-code',
    null: 'action-minus',
    server: 'nav-server',
    sftp: 'nav-transfer',
    es: 'nav-database',
    apply_asset: 'nav-monitors',
    login_confirm: 'nav-user-login',
    command_confirm: 'nav-terminal',
    login_asset_confirm: 'nav-monitor-terminal',
    view_secret: 'nav-key-search',
    change_secret: 'nav-key-reset',
    file_transfer: 'nav-transfer',
    download_replay: 'action-download',
    website: 'language-globe'
  },
  state: { ...statusIcons, all: 'nav-grid' },
  status: statusIcons,
  secret_type: {
    password: 'nav-lock',
    ssh_key: tabIcon('ssh_keys'),
    ssh_certificate: tabIcon('SSHCA'),
    access_key: tabIcon('access_keys'),
    token: 'nav-token',
    api_key: 'nav-key'
  },
  login_from: {
    st: 'nav-terminal',
    rt: 'nav-monitor',
    wt: 'nav-web-terminal',
    dt: 'nav-database',
    vt: 'nav-monitor-terminal',
    ag: 'nav-agent',
    ah: 'nav-agent'
  },
  connectivity: {
    '-': 'nav-help',
    na: 'action-minus',
    ok: 'action-activate',
    err: 'action-disable',
    rdp_err: 'nav-monitor',
    auth_err: 'nav-shield-alert',
    password_err: 'nav-lock',
    openssh_key_err: 'nav-key',
    ntlm_err: 'nav-lock',
    create_temp_err: 'nav-folder'
  },
  risk: {
    long_time_no_login: 'nav-user-login',
    new_found: 'nav-key-search',
    account_deleted: 'action-delete',
    groups_changed: 'nav-user-group',
    sudoers_changed: 'nav-shield',
    authorized_keys_changed: 'nav-key',
    password_expired: 'nav-lock-clock',
    long_time_password: 'nav-lock-clock',
    weak_password: 'nav-shield-alert',
    leaked_password: 'nav-shield-alert',
    repeated_password: 'action-copy-object'
  }
}

export function choiceIcon(field, value) {
  if (field.tree) return 'nav-folder'
  const key = field.value === 'protocols' ? 'protocol' : positiveKey(fieldKey(field.value))
  const token = String(value).toLowerCase()
  if (token === 'true' || token === 'false') {
    if (key === 'is_locked' || key === 'is_login_blocked') {
      return token === 'true' ? 'nav-lock' : 'action-unlock'
    }
    return token === 'true' ? 'action-activate' : 'action-disable'
  }
  if (key === 'status' && /^\d$/.test(token)) {
    return numericStatusIcon(field, Number(token)) || fieldIcon(field)
  }
  if (key === 'type' || key === 'platform' || key === 'protocol') {
    const icon = assetTypeIcon(token)
    if (icon) return icon
  }
  const options = choiceIcons[key]
  return options && Object.hasOwn(options, token) ? options[token] : fieldIcon(field)
}

// A quick filter describes a condition, not just a yes/no value. For example,
// "Never logged in" should use the login icon rather than a generic check.
export function quickFilterIcon(option) {
  if (option.icon) return option.icon
  const filter = option.filter || {}
  const key = filter.status ? 'status' : Object.keys(filter)[0]
  if (!key) return 'list-filter'
  const value = String(filter[key]).toLowerCase()
  if (key === 'is_valid') return value === 'false' ? 'search-invalid' : 'action-activate'
  if (key === 'is_active') return value === 'false' ? 'action-disable' : 'action-power'
  if ((key === 'category' || key === 'type') && !value) return 'nav-grid'
  if (Object.hasOwn(icons, key) && !['risk', 'category', 'type'].includes(key)) return icons[key]
  return choiceIcon({ value: key, type: 'choice' }, value)
}
