export const USER_CREATED_TEMPLATE = 'users/_msg_user_created.html'
export function templateDraft(template) {
  return {
    format: template.editor_format === 'markdown' ? 'markdown' : 'html',
    ...(template.template_name === USER_CREATED_TEMPLATE
      ? { subject: template.editable_subject ?? template.subject ?? '' }
      : {}),
    template_content:
      template.editor_content ??
      template.effective_content ??
      template.template_content ??
      template.content ??
      ''
  }
}

export function templateChanges(draft, baseline) {
  return Object.fromEntries(Object.entries(draft).filter(([key, value]) => value !== baseline[key]))
}

export function errorText(error, fallback) {
  const detail = error?.response?.data ?? error
  const flatten = (value) => {
    if (typeof value === 'string') return value
    if (value instanceof Error) return value.message
    if (Array.isArray(value)) return value.map(flatten).filter(Boolean).join('; ')
    if (value && typeof value === 'object') {
      return Object.values(value).map(flatten).filter(Boolean).join('; ')
    }
    return ''
  }
  return flatten(detail) || fallback
}

const USER_TEMPLATES = new Set([
  USER_CREATED_TEMPLATE,
  'authentication/_msg_reset_password.html',
  'authentication/_msg_rest_password_success.html',
  'authentication/_msg_rest_public_key_success.html',
  'users/_msg_password_expire_reminder.html',
  'users/_msg_account_expire_reminder.html',
  'users/_msg_reset_ssh_key.html',
  'users/_msg_reset_mfa.html'
])

// Describe the event, independently of editable subjects and template overrides.
const TEMPLATE_DESCRIPTIONS = {
  [USER_CREATED_TEMPLATE]: 'NotificationTemplates.UserCreatedHelp',
  'authentication/_msg_reset_password.html': 'NotificationTemplates.ResetPasswordHelp',
  'authentication/_msg_rest_password_success.html': 'NotificationTemplates.PasswordChangedHelp',
  'authentication/_msg_rest_public_key_success.html': 'NotificationTemplates.PublicKeyUpdatedHelp',
  'users/_msg_password_expire_reminder.html': 'NotificationTemplates.PasswordExpiringHelp',
  'users/_msg_account_expire_reminder.html': 'NotificationTemplates.UserExpiringHelp',
  'users/_msg_reset_ssh_key.html': 'NotificationTemplates.ResetSSHKeyHelp',
  'users/_msg_reset_mfa.html': 'NotificationTemplates.ResetMFAHelp',
  'authentication/_msg_login_blocked.html': 'NotificationTemplates.LoginBlockedHelp',
  'authentication/_msg_credential_created.html': 'NotificationTemplates.CredentialCreatedHelp',
  'authentication/_msg_credential_activity_digest.html':
    'NotificationTemplates.CredentialDigestHelp',
  'authentication/_msg_different_city.html': 'NotificationTemplates.DifferentCityLoginHelp',
  'authentication/_msg_oauth_bind.html': 'NotificationTemplates.OAuthBindHelp',
  'acls/user_login_reminder.html': 'NotificationTemplates.UserLoginHelp',
  'acls/asset_login_reminder.html': 'NotificationTemplates.AssetLoginHelp',
  'terminal/_msg_session_sharing.html': 'NotificationTemplates.SessionSharingHelp'
}

export function templateDescriptionKey(name) {
  return TEMPLATE_DESCRIPTIONS[name] || 'NotificationTemplates.EventHelp'
}

export function templateGroup(name) {
  if (USER_TEMPLATES.has(name) || name.startsWith('users/')) return 'User'
  if (name.startsWith('authentication/') || name.startsWith('acls/')) return 'Security'
  if (name.startsWith('terminal/')) return 'Session'
  return 'Other'
}

export function templateTitle(name, label, t) {
  if (name === USER_CREATED_TEMPLATE) return t('NotificationTemplates.Created')
  if (name === 'users/_msg_account_expire_reminder.html') {
    return t('NotificationTemplates.UserExpiring')
  }
  return label
}

export function groupTemplates(items, t) {
  return ['User', 'Security', 'Session', 'Other'].map((id) => ({
    id,
    label: t(`NotificationTemplates.${id}Group`),
    items: items.filter((item) => item.category === id)
  }))
}
