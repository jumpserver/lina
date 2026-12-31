// Only describe controls displayed in settings. The API can contain additional
// serializer fields (e.g. upload metadata) with no corresponding UI target.
import i18n from '@/i18n/i18n'
import store from '@/store'
import { createLdapConfig } from '../Auth/Ldap/config'
import { formSections as sshSections } from '../Feature/SSHCA/config'
import { getProvider, providerOptions } from '../Feature/Vault/config'

const { t, te } = i18n.global

// The UI often replaces an API label or splits the help into a summary and
// expandable details. Keep the API wording searchable as well.
function fieldText(namespace) {
  return (label, ...help) => {
    const key = (name) => (namespace && !name.includes('.') ? namespace + '.' + name : name)
    const description = help.length
      ? help
      : label
        ? [label + 'Summary', label + 'Help', label + 'Details']
        : []
    return {
      label: label && t(key(label)),
      helpText: description
        .map(key)
        .filter((id) => te(id))
        .map((id) => t(id))
        .join('\n')
    }
  }
}

function sections(groups, overrides = {}) {
  return Object.fromEntries(
    groups.map(({ title, fields }) => [
      title,
      Object.fromEntries(fields.map((name) => [name, overrides[name]]))
    ])
  )
}

function security(tab) {
  const login = fieldText('SecurityLoginSessionLayout')
  const auth = fieldText('SecurityAuthLayout')
  const limit = fieldText('SecurityLoginLimitLayout')
  const password = fieldText('SecurityPasswordLayout')
  const session = fieldText('SecuritySessionLayout')
  switch (tab) {
    case 'LoginSession':
      return {
        'PersonalSecurity.Web': {
          SESSION_EXPIRE_AT_BROWSER_CLOSE: login('BrowserClose'),
          SESSION_COOKIE_AGE: login('WebLifetime'),
          SESSION_RENEW_ON_REQUEST: login('RenewOnRequest'),
          SECURITY_WEB_IDLE_LOCK_TIME: login('IdleLock', 'WebIdleSummary', 'WebIdleDetails')
        },
        'PersonalSecurity.Client': {
          SECURITY_CLIENT_REAUTH_ON_EXIT: login('ClientExit'),
          SECURITY_CLIENT_MAX_SESSION_TIME: login('ClientLifetime'),
          SECURITY_CLIENT_IDLE_LOCK_TIME: login('IdleLock', 'ClientIdleSummary', 'ClientIdleHelp')
        }
      }
    case 'Auth':
      return {
        'SecurityAuthLayout.LoginProtection': {
          SECURITY_LOGIN_CAPTCHA_ENABLED: {},
          SECURITY_LOGIN_CHALLENGE_ENABLED: {}
        },
        'SecurityAuthLayout.UserProtection': {
          SECURITY_CHECK_DIFFERENT_CITY_LOGIN: {},
          SECURITY_UNCOMMON_USERS_TTL: auth('', 'InactiveUsersSummary', 'InactiveUsersDetails')
        },
        'SecurityAuthLayout.OTPAdvanced': {
          OTP_VALID_WINDOW: auth('', 'OTPWindowSummary', 'OTPWindowDetails'),
          OTP_ISSUER_NAME: {}
        },
        'SecurityAuthLayout.MFA': {
          SECURITY_MFA_AUTH: auth(
            '',
            'MFAScopeHelp',
            'MFANotEnforcedHelp',
            'MFAAllUsersHelp',
            'MFAAdminsOnlyHelp'
          ),
          SECURITY_MFA_IN_LOGIN_PAGE: {},
          SECURITY_MFA_AUTH_ENABLED_FOR_THIRD_PARTY: { helpText: t('ThirdPartyMfaHelpText') },
          SECURITY_MFA_BY_EMAIL: {},
          SECURITY_MFA_METHODS: {},
          SECURITY_MFA_VERIFY_TTL: auth('', 'MFAVerificationSummary', 'MFAVerificationDetails')
        }
      }
    case 'AuthLimit':
      return {
        'SecurityLoginLimitLayout.UserLimits': {
          SECURITY_LOGIN_LIMIT_COUNT: limit(
            'UserFailuresLimit',
            'UserFailuresSummary',
            'UserFailuresHelp'
          ),
          SECURITY_LOGIN_LIMIT_TIME: limit(
            'LockoutDuration',
            'UserLockoutSummary',
            'UserLockoutHelp'
          ),
          SECURITY_VIEW_BLOCKED_USERS: local(limit('LockedUsers'))
        },
        'SecurityLoginLimitLayout.LoginRules': {
          USER_LOGIN_SINGLE_MACHINE_ENABLED: {},
          ONLY_ALLOW_EXIST_USER_AUTH: limit(
            '',
            'ExistingUsersOnlySummary',
            'ExistingUsersOnlyDetails'
          ),
          ONLY_ALLOW_AUTH_FROM_SOURCE: limit(
            '',
            'AuthenticationSourceSummary',
            'AuthenticationSourceDetails'
          )
        },
        'SecurityLoginLimitLayout.IPLimits': {
          SECURITY_LOGIN_IP_LIMIT_COUNT: limit(
            'IPFailuresLimit',
            'IPFailuresSummary',
            'IPFailuresHelp'
          ),
          SECURITY_LOGIN_IP_LIMIT_TIME: limit(
            'LockoutDuration',
            'IPLockoutSummary',
            'IPLockoutHelp'
          ),
          SECURITY_VIEW_BLOCKED_IPS: local({ label: t('BlockedIPS') }),
          SECURITY_LOGIN_IP_WHITE_LIST: limit('', 'IPRuleHelp'),
          SECURITY_LOGIN_IP_BLACK_LIST: limit('', 'IPRuleHelp')
        }
      }
    case 'Password':
      return {
        'SecurityPasswordLayout.Lifetime': {
          SECURITY_PASSWORD_EXPIRATION_TIME_ADMIN: password('AdminExpiration'),
          SECURITY_PASSWORD_EXPIRATION_TIME: password('UserExpiration')
        },
        'SecurityPasswordLayout.TokenCleanup': {
          SECURITY_EXPIRED_TOKEN_RECORD_KEEP_DAYS: password('TokenRetention')
        },
        'SecurityPasswordLayout.Rules': {
          SECURITY_ADMIN_USER_PASSWORD_MIN_LENGTH: password('AdminMinLength'),
          SECURITY_PASSWORD_MIN_LENGTH: password('UserMinLength'),
          OLD_PASSWORD_HISTORY_LIMIT_COUNT: password('PasswordHistory'),
          SECURITY_PASSWORD_UPPER_CASE: password('RequireUppercase'),
          SECURITY_PASSWORD_LOWER_CASE: password('RequireLowercase'),
          SECURITY_PASSWORD_NUMBER: password('RequireNumber'),
          SECURITY_PASSWORD_SPECIAL_CHAR: password('RequireSpecial')
        },
        'SecurityPasswordLayout.WeakPasswords': {
          SECURITY_LEAK_PASSWORD_LIST: local({ label: t('LeakPasswordList') })
        }
      }
    case 'Session':
      return {
        'SecuritySessionLayout.Duration': {
          SECURITY_MAX_IDLE_TIME: session('IdleTimeout'),
          SECURITY_MAX_SESSION_TIME: session('SessionTimeout')
        },
        'SecuritySessionLayout.Collaboration': {
          SECURITY_SESSION_SHARE: {},
          VIEW_ASSET_ONLINE_SESSION_INFO: {}
        },
        'SecuritySessionLayout.WatermarkSettings': {
          SECURITY_WATERMARK_ENABLED: session('EnableWatermark'),
          SECURITY_WATERMARK_SESSION_CONTENT: session('SessionContent'),
          SECURITY_WATERMARK_CONSOLE_CONTENT: session('ConsoleContent'),
          SECURITY_WATERMARK_COLOR: {},
          SECURITY_WATERMARK_FONT_SIZE: session('FontSize'),
          SECURITY_WATERMARK_WIDTH: session('Width'),
          SECURITY_WATERMARK_HEIGHT: session('Height'),
          SECURITY_WATERMARK_ROTATE: session('Rotation')
        }
      }
  }
}

// A small number of management buttons and composite inputs have no serializer
// field. These are still gated by their page, tab and server-side category.
function local(meta) {
  return { ...meta, local: true }
}

function email() {
  const field = fieldText('EmailSettings')
  return {
    'SettingsForm.BasicSection': {
      EMAIL_PROTOCOL: field('Service'),
      EMAIL_HOST: field(
        'Host',
        'SMTPHostSummary',
        'ExchangeHostSummary',
        'SMTPHostHelp',
        'ExchangeHostHelp'
      ),
      EMAIL_PORT: {
        ...field('Port'),
        aliases: ['SMTP'],
        condition: t('SettingsSearch.SmtpRequired')
      },
      EMAIL_HOST_USER: field('Username'),
      EMAIL_HOST_PASSWORD: field('Password'),
      EMAIL_FROM: field('Sender')
    },
    'EmailSettings.EncryptionSection': {
      EMAIL_SECURITY_PROTOCOL: local({
        ...field('Encryption', 'UnencryptedHelp', 'SSLHelp', 'TLSHelp'),
        aliases: ['EMAIL_USE_SSL', 'EMAIL_USE_TLS']
      }),
      EMAIL_CERT_VERIFY_MODE: field('Verification'),
      EMAIL_CACERT_CONTENT: field('Certificate')
    },
    'EmailSettings.TestSection': {
      EMAIL_RECIPIENT: field('Recipient')
    }
  }
}

function ldap(category, remote) {
  const { prefix, key, sections: groups } = createLdapConfig(category)
  const field = fieldText('LdapSettings')
  const layout = sections(groups, {
    [prefix]: field(category === 'ldap_ha' ? 'EnableHA' : 'Enable'),
    [key('SERVER_URI')]: field('Server'),
    [key('BIND_DN')]: field('BindDN'),
    [key('BIND_PASSWORD')]: field('BindPassword'),
    [key('CONNECT_TIMEOUT')]: field('ConnectTimeout'),
    [key('TRANSPORT')]: local({
      label: t('EmailSettings.Encryption'),
      aliases: [key('START_TLS'), 'LDAPS']
    }),
    [key('CACERT_CONTENT')]: { label: t('CACertificate'), helpText: t('AuthLdapCACertHelpText') },
    [key('CERT_CONTENT')]: { label: t('ClientCertificate'), helpText: t('AuthLdapCertHelpText') },
    [key('KEY_CONTENT')]: {
      label: t('LdapSettings.PrivateKey'),
      helpText: t('AuthLdapKeyHelpText')
    },
    [key('SEARCH_OU')]: {
      label: t('LdapSettings.SearchBase'),
      helpText: t('LdapSettings.SearchBaseHelp', { separator: '|' })
    },
    [key('SEARCH_FILTER')]: field('Filter'),
    [key('USER_ATTR_MAP')]: field('Mapping'),
    [key('SEARCH_PAGED_SIZE')]: field('PageSize'),
    [key('CACHE_TIMEOUT')]: field('CacheTimeout'),
    [key('ALWAYS_UPDATE_USER')]: field('UpdateOnLogin'),
    [key('STRICT_SYNC')]: field('StrictSync'),
    [key('EXPAND_NESTED_GROUPS')]: {
      label: t('LdapSettings.ExpandNestedGroups'),
      helpText: t('LdapSettings.ExpandNestedGroupsHelp'),
      condition: t('LdapSettings.MemberOfRequired')
    }
  })

  // The schedule fields live in a dialog. Searching them should point at the
  // single management button and must never open that dialog automatically.
  const syncFields = {
    IS_PERIODIC: 'ScheduleEnabled',
    CRONTAB: 'CronExpression',
    INTERVAL: 'SyncInterval',
    RECEIVERS: 'SyncRecipients',
    ORG_IDS: 'SyncToOrganizations'
  }
  const aliases = []
  for (const [suffix, label] of Object.entries(syncFields)) {
    const name = key('SYNC_' + suffix)
    if (remote[name]) aliases.push(name, remote[name].label, t('LdapSettings.' + label))
  }
  layout['LdapSettings.Sync'][key('SYNC')] = local({
    label: t('SyncSetting'),
    aliases,
    helpText: t('LdapSettings.ScheduleHint')
  })
  return layout
}

function vault(remote) {
  const field = fieldText('AccountStorageSettings')
  const basic = {
    VAULT_ENABLED: field('ExternalStorage', 'ManagedInConfig', 'EnableSteps', 'DisableSteps')
  }
  // With external storage off, the status checkbox sits directly on the tab.
  if (store.getters.publicSettings.VAULT_ENABLED === false) {
    return { AccountStorage: basic }
  }
  const groups = {
    'SettingsForm.BasicSection': basic,
    StorageSetting: {
      VAULT_BACKEND: field('ServiceType'),
      HISTORY_ACCOUNT_CLEAN_LIMIT: field(
        'RecordLimit',
        'RecordHelp',
        'LocalRecordHelp',
        'RecordDetails'
      )
    }
  }
  for (const { value } of providerOptions) {
    const provider = getProvider(value)
    if (!remote[provider.secret]) continue
    Object.assign(
      groups,
      sections([{ title: 'AccountStorageSettings.Connection', fields: provider.fields }], {
        [provider.secret]: field('', 'SecretHelp'),
        VAULT_OPENBAO_ADDR: field('', 'AddressHelp'),
        VAULT_OPENBAO_MOUNT_POINT: field('', 'MountHelp'),
        VAULT_OPENBAO_VERIFY_TLS: field('Verification'),
        VAULT_OPENBAO_CACERT_CONTENT: { label: t('CACertificate') }
      })
    )
  }
  return groups
}

async function sms() {
  const { providerIds, getProvider } = await import('../Msg/SMS/providerConfig')
  const groups = {
    'SettingsForm.BasicSection': { SMS_ENABLED: { label: t('SMSSettings.Enable') } },
    'SMSSettings.Title': {
      SMS_BACKEND: { label: t('SMSProvider') },
      SMS_CODE_LENGTH: fieldText('SMSSettings')('CodeLength')
    }
  }
  for (const id of providerIds) {
    const { title, basic, template = [], secret } = getProvider(id)
    const condition = t('SettingsSearch.SmsProviderRequired', { provider: t(title) })
    groups[title] = Object.fromEntries(
      [...basic, ...template].map((name) => [
        name,
        { condition, helpText: name === secret ? t('SMSSettings.SecretHelp') : undefined }
      ])
    )
  }
  groups['SMSSettings.CustomHTTP'].CUSTOM_SMS_API_PARAMS.helpText = t('SMSSettings.ParamsHelp', {
    phones: '{phone_numbers}',
    code: '{code}'
  })
  groups['SMSSettings.TestSection'] = {
    SMS_TEST_PHONE: { label: t('SMSSettings.Recipient') }
  }
  return groups
}

function cleanup() {
  const field = fieldText('CleanupSettings')
  return {
    'CleanupSettings.Audit': {
      LOGIN_LOG_KEEP_DAYS: field('LoginLog'),
      OPERATE_LOG_KEEP_DAYS: field('Operations'),
      PASSWORD_CHANGE_LOG_KEEP_DAYS: field('PasswordChanges'),
      ACTIVITY_LOG_KEEP_DAYS: field('Activity')
    },
    'CleanupSettings.Tasks': {
      TASK_LOG_KEEP_DAYS: field('TaskLogs'),
      JOB_EXECUTION_KEEP_DAYS: field('Jobs'),
      CLOUD_SYNC_TASK_EXECUTION_KEEP_DAYS: field('CloudSync')
    },
    'CleanupSettings.Sessions': {
      TERMINAL_SESSION_KEEP_DURATION: field('SessionLogs'),
      FTP_LOG_KEEP_DAYS: field('Transfers')
    },
    'CleanupSettings.Accounts': {
      ACCOUNT_CHANGE_SECRET_RECORD_KEEP_DAYS: field('SecretChanges'),
      APPLICATION_RECORD_KEEP_DAYS: field('Applications')
    },
    'CleanupSettings.Notifications': {
      WEBHOOK_DELIVERY_KEEP_DAYS: field('WebhookDeliveries')
    }
  }
}

function terminal() {
  const field = fieldText('TerminalSettings')
  return {
    'TerminalSettings.Registration': {
      SECURITY_SERVICE_ACCOUNT_REGISTRATION: field(
        'Policy',
        'AutomaticHelp',
        'AlwaysHelp',
        'DisabledHelp'
      )
    },
    'SubscriptionSettings.ComponentHealthAlert': {
      TERMINAL_OFFLINE_NOTICE_INTERVAL_MINUTES: field(
        'OfflineReminderInterval',
        'OfflineReminderHelp'
      )
    },
    'TerminalSettings.Clients': {
      TERMINAL_KOKO_SSH_ENABLED: field('SSH'),
      TERMINAL_RAZOR_ENABLED: field('RDP'),
      TERMINAL_MAGNUS_ENABLED: field('Database')
    },
    'TerminalSettings.Terminal': {
      TERMINAL_PASSWORD_AUTH: field('Password'),
      TERMINAL_PUBLIC_KEY_AUTH: field('PublicKey'),
      TERMINAL_ASSET_LIST_SORT_BY: field('Sort'),
      TERMINAL_ASSET_LIST_PAGE_SIZE: field('PageSize')
    }
  }
}

function luna() {
  const field = fieldText('WebTerminalSettings')
  return {
    'WebTerminalSettings.General': {
      LUNA_DEFAULT_APPLET_CONNECTION_METHOD: field('Applet'),
      LUNA_DEFAULT_FILE_NAME_CONFLICT_RESOLUTION: field('FileConflict', 'ReplaceHelp', 'SuffixHelp')
    },
    'WebTerminalSettings.CommandLine': {
      LUNA_DEFAULT_TERMINAL_THEME_NAME: field('Theme'),
      LUNA_DEFAULT_CHARACTER_TERMINAL_FONT_SIZE: field('FontSize'),
      LUNA_DEFAULT_IS_BACKSPACE_AS_CTRL_H: field('Backspace'),
      LUNA_DEFAULT_IS_RIGHT_CLICK_QUICKLY_PASTE: field('QuickPaste')
    },
    'WebTerminalSettings.Desktop': {
      LUNA_DEFAULT_RDP_RESOLUTION: field('Resolution'),
      LUNA_DEFAULT_RDP_COLOR_QUALITY: field('ColorDepth'),
      LUNA_DEFAULT_KEYBOARD_LAYOUT: field('Keyboard'),
      LUNA_DEFAULT_RDP_SMART_SIZE: field('SmartSizing'),
      LUNA_DEFAULT_RDP_CLIENT_OPTION: field('ClientOptions')
    }
  }
}

function appearance() {
  const field = (name) => local(fieldText('AppearanceSettings')(name))
  return {
    'AppearanceSettings.General': {
      login_title: field('Product'),
      theme: field('Theme'),
      footer_content: field('Footer')
    },
    'AppearanceSettings.Images': {
      logo_index: field('WideLogo'),
      logo_logout: field('SmallLogo'),
      favicon: field('Favicon'),
      login_image: field('LoginImage')
    }
  }
}

async function systemTools() {
  const { tools } = await import('../Tool/config')
  return {
    'ToolSettings.NetworkTools': Object.fromEntries(
      tools.map(({ name, type }) => ['tool_' + type, local(fieldText('ToolSettings')(name))])
    ),
    Basic: {
      TOOL_USER_ENABLED: {
        label: t('ToolSettings.Enable'),
        helpText:
          t('ToolSettings.EnableHelp', {
            workbench: t('Workbench'),
            more: t('MenuMore'),
            tools: t('SystemTools')
          }) +
          ' ' +
          t('ToolSettings.EnableDetails')
      }
    }
  }
}

export async function getSections({ category, tab, service }, remote) {
  if (category.startsWith('security_')) return security(tab)
  const field = fieldText('')
  switch (category) {
    case 'basic':
      return {
        SiteInfo: { SITE_URL: field('', 'SiteUrlHelp', 'SiteURLTip') },
        HelpMenu: {
          HELP_DOCUMENT_URL: {
            helpText: t('HelpMenuLinkHelp', { menu: t('Help') + ' → ' + t('Docs') })
          },
          HELP_SUPPORT_URL: {
            helpText: t('HelpMenuLinkHelp', { menu: t('Help') + ' → ' + t('Support') })
          }
        }
      }
    case 'auth':
      return {
        BasicSettings: {
          EMAIL_SUFFIX: field('AuthBasicSettings.EmailSuffix', 'AuthBasicSettings.EmailSuffixHelp'),
          FORGOT_PASSWORD_URL: field('ForgotPasswordURL', 'AuthBasicSettings.ForgotPasswordHelp')
        },
        'AuthBasicSettings.RedirectTitle': {
          LOGIN_REDIRECT_TO_BACKEND: field('AuthBasicSettings.RedirectTarget'),
          LOGIN_REDIRECT_MSG_ENABLED: {
            ...field('AuthBasicSettings.RedirectNotice'),
            condition: remote.LOGIN_REDIRECT_TO_BACKEND && t('SettingsSearch.LoginRedirectRequired')
          }
        }
      }
    case 'ldap':
    case 'ldap_ha':
      return ldap(category, remote)
    case 'email':
      return email()
    case 'sms':
      return sms()
    case 'announcement':
      return {
        'SettingsForm.BasicSection': { ANNOUNCEMENT_ENABLED: field('AnnouncementSettings.Enable') },
        'AnnouncementSettings.Content': { SUBJECT: {}, CONTENT: {}, LINK: {} },
        'AnnouncementSettings.Schedule': { DATE_START: {}, DATE_END: {} }
      }
    case 'chat':
      return {
        'SettingsForm.BasicSection': { CHAT_AI_ENABLED: field('ChatAIForm.Enable') },
        ChatAIConfiguration: {
          CHAT_AI_METHOD: field(
            'ChatAIMethod',
            'ChatAIForm.APIHelp',
            'ChatAIIframeConnectionDescription',
            'ChatAIIframeSecurity',
            'ChatAICapabilityHint'
          )
        },
        ChatAIIframeMethod: { CHAT_AI_EMBED_URL: field('ChatAIIframeURL', 'ChatAIIframeURLHint') },
        ChatAIConnectionSection: {
          CHAT_AI_BASE_URL: field('ChatAIBaseURL', 'ChatAIBaseURLHint'),
          CHAT_AI_API_TYPE: field('ChatAIForm.APIType', 'ChatAIForm.APITypeHelp', 'AutoDetect'),
          CHAT_AI_API_KEY: field('ChatAIAPIKey', 'ChatAIForm.KeyHelp', 'ChatAIForm.KeyDetails'),
          CHAT_AI_PROXY: field('ChatAIProxy', 'ChatAIProxyHint'),
          CHAT_AI_IGNORE_VERIFY_CERTS: field('AllowInvalidCert', 'ChatAIForm.IgnoreCertHelp'),
          CHAT_AI_MODEL: field('ChatAIModel', 'ChatAIForm.ModelHelp')
        }
      }
    case 'mcp':
      return {
        'MCPSettings.Title': {
          MCP_ENABLED: field('MCPEnabled', 'MCPEnabledHelp', 'MCPSettings.EnabledDetails'),
          MCP_PUBLIC_URL: field('MCPPublicURL', 'MCPPublicURLHelp', 'MCPSettings.URLDetails'),
          MCP_DCR_ENABLED: field(
            'MCPAllowRegistration',
            'MCPRegistrationHelp',
            'MCPSettings.RegistrationDetails'
          )
        }
      }
    case 'ops':
      return {
        'JobCenterSettings.Execution': {
          SECURITY_COMMAND_EXECUTION: field('JobCenterSettings.Enable'),
          ANSIBLE_DOCKER_ENABLED: field('', 'JobCenterSettings.IsolationHelp')
        },
        'JobCenterSettings.Restrictions': { SECURITY_COMMAND_BLACKLIST: {} }
      }
    case 'ticket':
      return {
        'TicketSettings.General': {
          TICKETS_ENABLED: field('TicketSettings.Enable'),
          TICKETS_DIRECT_APPROVE: field('', 'TicketSettings.DirectApprovalHelp'),
          TICKET_ATTACHMENT_RETENTION_DAYS: field('TicketSettings.Retention')
        },
        'TicketSettings.Authorization': {
          TICKET_APPLY_ASSET_SCOPE: field('TicketSettings.VisibleAssetScope'),
          TICKET_AUTHORIZE_DEFAULT_TIME: field('TicketSettings.Duration'),
          TICKET_AUTHORIZE_DEFAULT_TIME_UNIT: field('TicketSettings.DurationUnit')
        }
      }
    case 'virtualapp':
      return {
        VirtualApps: {
          VIRTUAL_APP_ENABLED: {
            label: t('VirtualAppSettings.Enable'),
            helpText: t('VirtualAppSettings.EnableHelp', {
              apps: t('VirtualApp'),
              providers: t('AppProvider')
            })
          }
        }
      }
    case 'vault':
      return vault(remote)
    case 'ssh_ca':
      return sections(sshSections, {
        SSH_CA_ENABLED: field('SSHCAForm.Enable'),
        SSH_CA_OPENBAO_ADDR: field(
          'SSHCAOpenBaoAddress',
          'SSHCAAddressHelp',
          'SSHCAForm.AddressDetails'
        ),
        SSH_CA_OPENBAO_TOKEN: field(
          'SSHCAToken',
          'AccountStorageSettings.SecretHelp',
          'SSHCATokenHelp'
        ),
        SSH_CA_OPENBAO_TIMEOUT: field('SSHCAForm.Timeout'),
        SSH_CA_OPENBAO_CERT_VERIFY_MODE: {
          ...field('EmailSettings.Verification', 'SSHCAForm.CustomCAHelp', 'SSHCAForm.VerifyOff'),
          aliases: ['SSH_CA_OPENBAO_VERIFY_TLS']
        },
        SSH_CA_OPENBAO_CACERT_CONTENT: field('CACertificate', 'SSHCAForm.CertificateHelp'),
        SSH_CA_OPENBAO_MOUNT_POINT: field('SSHCAMountPoint', 'SSHCAForm.MountHelp'),
        SSH_CA_OPENBAO_ROLE: field('SSHCARole', 'SSHCAForm.RoleHelp'),
        SSH_CA_OPENBAO_TTL: field('SSHCAForm.Validity'),
        SSH_CA_OPENBAO_SOURCE_ADDRESS: field(
          'SSHCAAllowedSources',
          'SSHCAForm.SourcesHelp',
          'SSHCAForm.SourcesDetails'
        )
      })
    case 'terminal':
      return terminal()
    case 'luna':
      return luna()
    case 'clean':
      return cleanup()
    case 'tool':
      return systemTools()
    case 'interface':
      return appearance()
    default:
      if (!service) return {}
      // Construct only the shared service definitions. Do not invoke validators,
      // hidden predicates, draft readers or controls that depend on live values.
      const { getServiceDefinition } = await import('../Auth/services/forms')
      return getServiceDefinition({ service, $t: t, $i18n: { locale: i18n.global.locale.value } })
        .sections
  }
}
