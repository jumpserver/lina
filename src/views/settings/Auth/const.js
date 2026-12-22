import store from '@/store'
import i18n from '@/i18n/i18n'
import { ObjectLocalStorage } from '@/utils/common/objectLocalStorage'
import { getAssetUrl } from '@/utils/assets'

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
    logo: getAssetUrl('img/auth/ldap_ha_logo.svg'),
    title: t('AuthIntegrations.LdapHA'),
    authKey: 'AUTH_LDAP_HA',
    description: t('AuthIntegrations.LdapHAHelp'),
    type: 'directory'
  }
  const xpackBackends = [
    {
      name: 'OIDC',
      title: t('OIDC'),
      logo: getAssetUrl('img/auth/oidc_logo.svg'),
      authKey: 'AUTH_OPENID',
      type: 'SSO',
      description: t('AuthIntegrations.OidcHelp')
    },
    {
      name: 'SAML2',
      logo: getAssetUrl('img/auth/saml2_logo.svg'),
      title: t('AuthIntegrations.Saml'),
      authKey: 'AUTH_SAML2',
      type: 'SSO',
      description: t('AuthIntegrations.SamlHelp')
    },
    {
      name: 'OAuth2',
      logo: getAssetUrl('img/auth/oauth2_logo.svg'),
      title: t('OAuth2'),
      authKey: 'AUTH_OAUTH2',
      type: 'SSO',
      description: t('AuthIntegrations.OAuthHelp')
    },
    {
      name: 'WeCom',
      logo: getAssetUrl('img/auth/wecom_logo.svg'),
      title: t('WeCom'),
      authKey: 'AUTH_WECOM',
      type: 'collaboration'
    },
    {
      name: 'DingTalk',
      logo: getAssetUrl('img/auth/dingtalk_logo.svg'),
      title: t('DingTalk'),
      authKey: 'AUTH_DINGTALK',
      type: 'collaboration'
    },
    {
      name: 'FeiShu',
      logo: getAssetUrl('img/auth/feishu_logo.svg'),
      title: t('FeiShu'),
      authKey: 'AUTH_FEISHU',
      type: 'collaboration'
    },
    {
      name: 'Lark',
      logo: getAssetUrl('img/auth/lark_logo.svg'),
      title: t('AuthIntegrations.Lark'),
      authKey: 'AUTH_LARK',
      type: 'collaboration'
    },
    {
      name: 'Slack',
      logo: getAssetUrl('img/auth/slack_logo.svg'),
      title: t('Slack'),
      authKey: 'AUTH_SLACK',
      type: 'collaboration'
    },
    {
      name: 'Radius',
      logo: getAssetUrl('img/auth/radius_logo.svg'),
      title: t('AuthIntegrations.Radius'),
      authKey: 'AUTH_RADIUS',
      type: 'directory',
      description: t('AuthIntegrations.RadiusHelp')
    },
    {
      name: 'UKey',
      logo: getAssetUrl('img/auth/ukey_logo.svg'),
      title: t('AuthIntegrations.UKey'),
      authKey: 'AUTH_UKEY',
      description: t('AuthIntegrations.UKeyHelp'),
      type: 'device'
    }
  ]

  const authItems = [
    {
      name: 'LDAP',
      logo: getAssetUrl('img/auth/ldap_logo.svg'),
      title: t('AuthIntegrations.Ldap'),
      authKey: 'AUTH_LDAP',
      type: 'directory',
      description: t('AuthIntegrations.LdapHelp')
    },
    ...(licensed ? [ldapHA] : []),
    {
      name: 'CAS',
      logo: getAssetUrl('img/auth/cas_logo.svg'),
      title: t('CAS'),
      authKey: 'AUTH_CAS',
      description: t('AuthIntegrations.CasHelp'),
      type: 'SSO'
    },
    {
      name: 'Passkey',
      logo: getAssetUrl('img/auth/passkey_logo.svg'),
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
