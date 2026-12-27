import store from '@/store'
import i18n from '@/i18n/i18n'
import { ObjectLocalStorage } from '@/utils/common/objectLocalStorage'
import { getAuthLogo } from '@/utils/assets'

const t = i18n.global.t.bind(i18n.global)

export const authLocalStorage = new ObjectLocalStorage('auth')

function enableLabel({ name, title }) {
  if (name === 'LDAP') return t('LdapSettings.Enable')
  if (name === 'LdapHA') return t('LdapSettings.EnableHA')
  const spaced = /^zh/.test(i18n.global.locale.value) && /^[A-Za-z]/.test(title)
  return t('AuthServiceForm.Enable', { service: spaced ? ' ' + title + ' ' : title })
}

export function getAuthItems() {
  const licensed = store.getters.hasValidLicense
  const ldapHA = {
    name: 'LdapHA',
    logo: getAuthLogo('ldap_ha'),
    title: t('AuthIntegrations.LdapHA'),
    authKey: 'AUTH_LDAP_HA',
    description: t('AuthIntegrations.LdapHAHelp'),
    type: 'directory'
  }
  const xpackBackends = [
    {
      name: 'OIDC',
      title: t('OIDC'),
      logo: getAuthLogo('oidc'),
      authKey: 'AUTH_OPENID',
      type: 'SSO',
      description: t('AuthIntegrations.OidcHelp')
    },
    {
      name: 'SAML2',
      logo: getAuthLogo('saml2'),
      title: t('AuthIntegrations.Saml'),
      authKey: 'AUTH_SAML2',
      type: 'SSO',
      description: t('AuthIntegrations.SamlHelp')
    },
    {
      name: 'OAuth2',
      logo: getAuthLogo('oauth2'),
      title: t('OAuth2'),
      authKey: 'AUTH_OAUTH2',
      type: 'SSO',
      description: t('AuthIntegrations.OAuthHelp')
    },
    {
      name: 'WeCom',
      logo: getAuthLogo('wecom'),
      title: t('WeCom'),
      authKey: 'AUTH_WECOM',
      type: 'collaboration'
    },
    {
      name: 'DingTalk',
      logo: getAuthLogo('dingtalk'),
      title: t('DingTalk'),
      authKey: 'AUTH_DINGTALK',
      type: 'collaboration'
    },
    {
      name: 'FeiShu',
      logo: getAuthLogo('feishu'),
      title: t('FeiShu'),
      authKey: 'AUTH_FEISHU',
      type: 'collaboration'
    },
    {
      name: 'Lark',
      logo: getAuthLogo('lark'),
      title: t('AuthIntegrations.Lark'),
      authKey: 'AUTH_LARK',
      type: 'collaboration'
    },
    {
      name: 'Slack',
      logo: getAuthLogo('slack'),
      title: t('Slack'),
      authKey: 'AUTH_SLACK',
      type: 'collaboration'
    },
    {
      name: 'Radius',
      logo: getAuthLogo('radius'),
      title: t('AuthIntegrations.Radius'),
      authKey: 'AUTH_RADIUS',
      type: 'directory',
      description: t('AuthIntegrations.RadiusHelp')
    },
    {
      name: 'UKey',
      logo: getAuthLogo('ukey'),
      title: t('AuthIntegrations.UKey'),
      authKey: 'AUTH_UKEY',
      description: t('AuthIntegrations.UKeyHelp'),
      type: 'device'
    }
  ]

  const authItems = [
    {
      name: 'LDAP',
      logo: getAuthLogo('ldap'),
      title: t('AuthIntegrations.Ldap'),
      authKey: 'AUTH_LDAP',
      type: 'directory',
      description: t('AuthIntegrations.LdapHelp')
    },
    ...(licensed ? [ldapHA] : []),
    {
      name: 'CAS',
      logo: getAuthLogo('cas'),
      title: t('CAS'),
      authKey: 'AUTH_CAS',
      description: t('AuthIntegrations.CasHelp'),
      type: 'SSO'
    },
    {
      name: 'Passkey',
      logo: getAuthLogo('passkey'),
      title: t('Passkey'),
      authKey: 'AUTH_PASSKEY',
      description: t('PasskeySummary'),
      type: 'device'
    }
  ]

  if (licensed) {
    authItems.push(...xpackBackends)
  }
  return authItems.map((item) => ({
    ...item,
    enableLabel: enableLabel(item),
    description: item.description || t('AuthIntegrations.PlatformHelp', { platform: item.title })
  }))
}

export function groupAuthMethods(items) {
  return [
    { id: 'directory', label: t('AuthIntegrations.Directory') },
    { id: 'SSO', label: t('SSO') },
    { id: 'collaboration', label: t('AuthIntegrations.Collaboration') },
    { id: 'device', label: t('AuthIntegrations.Device') }
  ].map(({ id, label }) => ({
    id,
    label,
    items: items.filter((item) => item.type === id)
  }))
}
