import store from '@/store'
import { Select2 } from '@/components/Form/FormFields'
import i18n from '@/i18n/i18n'
import { ObjectLocalStorage } from '@/utils/common/objectLocalStorage'
import { getAssetUrl } from '@/utils/assets'

const t = i18n.global.t.bind(i18n.global)

export const authLocalStorage = new ObjectLocalStorage('auth')

export function getOrgSelect2Meta() {
  return {
    component: Select2,
    el: {
      multiple: true,
      ajax: {
        url: '/api/v1/orgs/orgs/',
        transformOption: (item) => {
          return { label: item.name, value: item.id }
        }
      }
    },
    hidden: () => {
      return !store.getters.hasValidLicense
    }
  }
}

export function getAuthItems() {
  const xpackBackends = [
    {
      name: 'LdapHA',
      logo: getAssetUrl('img/auth/ldap_logo.png'),
      title: t('AuthIntegrations.LdapHA'),
      authKey: 'AUTH_LDAP_HA',
      description: t('AuthIntegrations.LdapHAHelp'),
      type: 'directory'
    },
    {
      name: 'OIDC',
      title: t('OIDC'),
      logo: getAssetUrl('img/auth/oidc_logo.png'),
      authKey: 'AUTH_OPENID',
      type: 'SSO',
      description: t('AuthIntegrations.OidcHelp')
    },
    {
      name: 'SAML2',
      logo: getAssetUrl('img/auth/saml2_logo.png'),
      title: t('AuthIntegrations.Saml'),
      authKey: 'AUTH_SAML2',
      type: 'SSO',
      description: t('AuthIntegrations.SamlHelp')
    },
    {
      name: 'OAuth2',
      logo: getAssetUrl('img/auth/oauth2_logo.png'),
      title: t('OAuth2'),
      authKey: 'AUTH_OAUTH2',
      type: 'SSO',
      description: t('AuthIntegrations.OAuthHelp')
    },
    {
      name: 'WeCom',
      logo: getAssetUrl('img/auth/wecom_logo.png'),
      title: t('WeCom'),
      authKey: 'AUTH_WECOM',
      type: 'collaboration'
    },
    {
      name: 'DingTalk',
      logo: getAssetUrl('img/auth/dingtalk_logo.webp'),
      title: t('DingTalk'),
      authKey: 'AUTH_DINGTALK',
      type: 'collaboration'
    },
    {
      name: 'FeiShu',
      logo: getAssetUrl('img/auth/feishu_logo.png'),
      title: t('FeiShu'),
      authKey: 'AUTH_FEISHU',
      type: 'collaboration'
    },
    {
      name: 'Lark',
      logo: getAssetUrl('img/auth/lark_logo.png'),
      title: t('AuthIntegrations.Lark'),
      authKey: 'AUTH_LARK',
      type: 'collaboration'
    },
    {
      name: 'Slack',
      logo: getAssetUrl('img/auth/slack_logo.png'),
      title: t('Slack'),
      authKey: 'AUTH_SLACK',
      type: 'collaboration'
    },
    {
      name: 'Radius',
      logo: getAssetUrl('img/auth/radius_logo.png'),
      title: t('AuthIntegrations.Radius'),
      authKey: 'AUTH_RADIUS',
      type: 'directory',
      description: t('AuthIntegrations.RadiusHelp')
    },
    {
      name: 'UKey',
      logo: getAssetUrl('img/auth/ukey_logo.png'),
      title: t('AuthIntegrations.UKey'),
      authKey: 'AUTH_UKEY',
      description: t('AuthIntegrations.UKeyHelp'),
      type: 'device'
    }
  ]

  const authItems = [
    {
      name: 'LDAP',
      logo: getAssetUrl('img/auth/ldap_logo.png'),
      title: t('AuthIntegrations.Ldap'),
      authKey: 'AUTH_LDAP',
      type: 'directory',
      description: t('AuthIntegrations.LdapHelp')
    },
    {
      name: 'CAS',
      logo: getAssetUrl('img/auth/cas_logo.png'),
      title: t('CAS'),
      authKey: 'AUTH_CAS',
      description: t('AuthIntegrations.CasHelp'),
      type: 'SSO'
    },
    {
      name: 'Passkey',
      logo: getAssetUrl('img/auth/passkey_logo.png'),
      title: t('Passkey'),
      authKey: 'AUTH_PASSKEY',
      description: t('PasskeySummary'),
      type: 'device'
    }
  ]

  if (store.getters.hasValidLicense) {
    authItems.push(...xpackBackends)
  }
  return authItems.map((item) => ({
    ...item,
    description: item.description || t('AuthIntegrations.PlatformHelp', { platform: item.title })
  }))
}
