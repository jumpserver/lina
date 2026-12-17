import { h } from 'vue'
import { SettingsImageInput } from '@/components/Settings'

const endpoints = {
  AUTH_OPENID_PROVIDER_AUTHORIZATION_ENDPOINT: 'OidcAuthorizationEndpoint',
  AUTH_OPENID_PROVIDER_TOKEN_ENDPOINT: 'OidcTokenEndpoint',
  AUTH_OPENID_PROVIDER_JWKS_ENDPOINT: 'OidcJwksEndpoint',
  AUTH_OPENID_PROVIDER_USERINFO_ENDPOINT: 'OidcUserInfoEndpoint',
  AUTH_OPENID_PROVIDER_END_SESSION_ENDPOINT: 'OidcEndSessionEndpoint'
}

function providerInput(vm, input, hidden, extra) {
  const required = (form) => !!form[vm.service.authKey] && !hidden(form)
  return input({
    ...extra,
    hidden,
    required,
    rules: [
      {
        trigger: 'blur',
        validator: (_rule, value, done) => {
          const form = vm.$refs.settingsForm.getValues()
          done(
            required(form) && !value?.trim() ? new Error(vm.$t('FieldRequiredError')) : undefined
          )
        }
      }
    ]
  })
}

export const federatedForms = {
  OIDC(
    {
      enable,
      t,
      text,
      input,
      checkbox,
      secret,
      number,
      radio,
      verification,
      certificate,
      mapping,
      orgs
    },
    vm
  ) {
    const hasVerifyMode = (form) => !!form.AUTH_OPENID_CERT_VERIFY_MODE
    const customCA = (form) => form.AUTH_OPENID_CERT_VERIFY_MODE === 'custom_ca'
    const inactiveCA = (form) =>
      hasVerifyMode(form) ? !customCA(form) : form.AUTH_OPENID_IGNORE_SSL_VERIFICATION
    const changeVerification = ([value], updateForm) => {
      const form = vm.$refs.settingsForm
      form.clearFieldErrors(['AUTH_OPENID_CACERT_CONTENT'])
      // A replacement belongs to custom CA verification only. Keep the saved
      // certificate available to inspect or clear when verification changes.
      const saved = form.initialRenderedFormValue?.AUTH_OPENID_CACERT_CONTENT
      if (saved && ['system', 'none', true].includes(value)) {
        updateForm({ AUTH_OPENID_CACERT_CONTENT: { ...saved } })
      }
    }
    const hideForKeycloak = (form) => form.AUTH_OPENID_KEYCLOAK
    const hideForStandard = (form) => !form.AUTH_OPENID_KEYCLOAK
    // Older servers expose a plain string and cannot store session-encrypted keys.
    const supportsSigningKey = () =>
      Object.hasOwn(vm.configuredSecrets, 'AUTH_OPENID_PROVIDER_SIGNATURE_KEY')
    const usesSeparateKey = (algorithm) => ['HS384', 'HS512'].includes(algorithm)
    const clearKeycloakErrors = () =>
      vm.$refs.settingsForm.clearFieldErrors(['AUTH_OPENID_SERVER_URL', 'AUTH_OPENID_REALM_NAME'])
    return {
      sections: {
        'SettingsForm.BasicSection': {
          AUTH_OPENID: {
            ...enable,
            helpText: '',
            on: {
              change: ([enabled]) => {
                if (!enabled) clearKeycloakErrors()
              }
            }
          }
        },
        AuthSettings: {
          AUTH_OPENID_KEYCLOAK: radio(
            text('OidcMode'),
            [
              { value: false, label: text('StandardOidc') },
              { value: true, label: text('Keycloak') }
            ],
            {
              helpText: (keycloak) => text(keycloak ? 'KeycloakHelp' : 'StandardOidcHelp'),
              on: {
                change: ([keycloak]) => {
                  if (!keycloak) clearKeycloakErrors()
                }
              }
            }
          ),
          BASE_SITE_URL: input({ label: text('SiteURL'), helpText: text('SiteURLHelp') }),
          AUTH_OPENID_CLIENT_ID: input({ label: text('ClientID') }),
          AUTH_OPENID_CLIENT_SECRET: secret({ label: text('ClientSecret') }),
          AUTH_OPENID_CLIENT_AUTH_METHOD: radio(
            text('ClientAuth'),
            [
              { value: 'client_secret_basic', label: text('ClientBasic') },
              { value: 'client_secret_post', label: text('ClientPost') }
            ],
            {
              helpText: (method) =>
                text(method === 'client_secret_post' ? 'ClientPostHelp' : 'ClientBasicHelp')
            }
          ),
          AUTH_OPENID_SCOPES: input({
            label: text('Scopes'),
            placeholder: 'openid profile email',
            helpText: text('OidcScopesHelp')
          })
        },
        'AuthServiceForm.StandardOidc': {
          AUTH_OPENID_PROVIDER_ENDPOINT: input({
            hidden: hideForKeycloak,
            label: text('IssuerURL'),
            placeholder: 'https://id.example.org',
            helpText: text('IssuerHelp')
          }),
          ...Object.fromEntries(
            Object.entries(endpoints).map(([key, label]) => [
              key,
              input({ label: text(label), hidden: hideForKeycloak })
            ])
          )
        },
        'AuthServiceForm.Keycloak': {
          AUTH_OPENID_SERVER_URL: providerInput(vm, input, hideForStandard, {
            label: text('KeycloakServer'),
            placeholder: 'https://keycloak.example.org',
            helpText: text('KeycloakServerHelp')
          }),
          AUTH_OPENID_REALM_NAME: providerInput(vm, input, hideForStandard, {
            label: text('Realm'),
            placeholder: 'example'
          })
        },
        'AuthServiceForm.Security': {
          AUTH_OPENID_CERT_VERIFY_MODE: verification({
            hidden: (form) => !hasVerifyMode(form),
            on: { change: changeVerification }
          }),
          // Older Core versions can only persist the boolean verification switch.
          AUTH_OPENID_IGNORE_SSL_VERIFICATION: radio(
            t('AccountStorageSettings.Verification'),
            [
              { value: false, label: t('AccountStorageSettings.VerificationOn') },
              { value: true, label: t('AccountStorageSettings.VerificationOff') }
            ],
            {
              hidden: hasVerifyMode,
              on: { change: changeVerification },
              helpText: (ignore) => text(ignore ? 'SkipVerificationHelp' : 'OidcVerificationHelp')
            }
          ),
          AUTH_OPENID_CACERT_CONTENT: certificate('AUTH_OPENID_CACERT_CONTENT', {
            hidden: (form) => {
              const ca = form.AUTH_OPENID_CACERT_CONTENT
              return inactiveCA(form) && (!ca?.summary || !!ca.content || !!ca.invalid)
            },
            remoteOnly: true,
            required: customCA,
            inactive: inactiveCA,
            helpText: '',
            clearUrl: '/api/v1/settings/oidc/certificate/clear/'
          }),
          AUTH_OPENID_PKCE: checkbox({ label: text('EnablePkce'), helpText: text('PkceHelp') }),
          AUTH_OPENID_CODE_CHALLENGE_METHOD: radio(
            text('CodeChallenge'),
            ['S256', 'plain'].map((value) => ({ value, label: value })),
            {
              hidden: (form) => !form.AUTH_OPENID_PKCE,
              helpText: (method) => text(method === 'plain' ? 'PlainHelp' : 'S256Help')
            }
          ),
          AUTH_OPENID_USE_STATE: checkbox({
            label: text('UseState'),
            helpText: text('StateHelp')
          }),
          AUTH_OPENID_USE_NONCE: checkbox({
            label: text('UseNonce'),
            helpText: text('NonceHelp')
          }),
          AUTH_OPENID_PROVIDER_SIGNATURE_ALG: input({
            selectFromChoices: { style: { minWidth: 'min(160px, 100%)' } },
            helpText: (algorithm) => {
              if (!supportsSigningKey() || !algorithm || usesSeparateKey(algorithm)) {
                return text('SignatureAlgorithmHelp')
              }
              return text(algorithm === 'HS256' ? 'ClientSecretSignatureHelp' : 'JwksSignatureHelp')
            }
          }),
          AUTH_OPENID_PROVIDER_SIGNATURE_KEY: secret({
            label: text('SigningKey'),
            helpText: text('SigningKeyHelp'),
            hidden: (form) =>
              !supportsSigningKey() || !usesSeparateKey(form.AUTH_OPENID_PROVIDER_SIGNATURE_ALG)
          }),
          AUTH_OPENID_ID_TOKEN_MAX_AGE: {
            ...number(0, undefined, text('TokenMaxAge'), t('SecurityAuthLayout.Seconds')),
            helpText: text('TokenMaxAgeHelp')
          },
          AUTH_OPENID_ID_TOKEN_INCLUDE_CLAIMS: checkbox({
            label: text('TokenClaims'),
            helpText: text('TokenClaimsHelp')
          }),
          AUTH_OPENID_SHARE_SESSION: checkbox({ helpText: text('ShareSessionHelp') })
        },
        'AuthServiceForm.Users': {
          AUTH_OPENID_USER_ATTR_MAP: mapping,
          OPENID_ORG_IDS: orgs,
          AUTH_OPENID_ALWAYS_UPDATE_USER: checkbox({ helpText: text('UpdateOnLoginHelp') })
        }
      }
    }
  },
  OAuth2({
    enable,
    t,
    text,
    input,
    secret,
    radio,
    verification,
    checkbox,
    logout,
    certificate,
    mapping,
    orgs
  }) {
    const tokenMethodHelp = {
      GET: t('AuthServiceForm.TokenGetHelp'),
      POST: t('AuthServiceForm.TokenPostFormHelp'),
      POST_JSON: t('AuthServiceForm.TokenPostJsonHelp')
    }
    return {
      sections: {
        'SettingsForm.BasicSection': { AUTH_OAUTH2: enable },
        AuthSettings: {
          AUTH_OAUTH2_PROVIDER: input({
            label: text('ProviderName'),
            helpText: text('ProviderNameHelp')
          }),
          AUTH_OAUTH2_LOGO_PATH: {
            label: text('ProviderLogo'),
            component: SettingsImageInput,
            el: {
              field: 'AUTH_OAUTH2_LOGO_PATH',
              title: text('ProviderLogo'),
              hint: text('LogoHint')
            }
          },
          AUTH_OAUTH2_CLIENT_ID: input({ label: text('ClientID') }),
          AUTH_OAUTH2_CLIENT_SECRET: secret({ label: text('ClientSecret') }),
          AUTH_OAUTH2_SCOPE: input({ label: text('Scopes'), required: false })
        },
        'AuthServiceForm.Endpoints': {
          AUTH_OAUTH2_PROVIDER_AUTHORIZATION_ENDPOINT: input(),
          AUTH_OAUTH2_ACCESS_TOKEN_ENDPOINT: input(),
          AUTH_OAUTH2_ACCESS_TOKEN_METHOD: radio(
            text('TokenRequest'),
            [
              { value: 'GET', label: text('Get') },
              { value: 'POST', label: text('PostForm') },
              { value: 'POST_JSON', label: text('PostJSON') }
            ],
            {
              helpText: (method) => tokenMethodHelp[method] || text('TokenRequestHelp')
            }
          ),
          AUTH_OAUTH2_PROVIDER_USERINFO_ENDPOINT: input(),
          AUTH_OAUTH2_PROVIDER_END_SESSION_ENDPOINT: input(),
          AUTH_OAUTH2_LOGOUT_COMPLETELY: logout
        },
        'AuthServiceForm.Security': {
          AUTH_OAUTH2_CERT_VERIFY_MODE: verification(),
          AUTH_OAUTH2_CACERT_CONTENT: certificate('AUTH_OAUTH2_CACERT_CONTENT', {
            hidden: (values) => values.AUTH_OAUTH2_CERT_VERIFY_MODE !== 'custom_ca',
            required: true
          })
        },
        'AuthServiceForm.Users': {
          AUTH_OAUTH2_USER_ATTR_MAP: { ...mapping, helpDetails: text('MappingDetails') },
          OAUTH2_GROUP_ATTRIBUTE: input({
            label: t('OAuth2UserGroupAttribute'),
            helpText: text('GroupHelp'),
            helpDetails: text('GroupDetails')
          }),
          OAUTH2_ORG_IDS: orgs,
          AUTH_OAUTH2_ALWAYS_UPDATE_USER: checkbox({ helpText: text('UpdateOnLoginHelp') })
        }
      }
    }
  },
  SAML2(
    {
      enable,
      text,
      input,
      json,
      radio,
      checkbox,
      logout,
      certificate,
      verification,
      mapping,
      orgs
    },
    vm
  ) {
    const useXML = (values) => values.SAML2_IDP_METADATA_SOURCE === 'xml'
    const clearMetadataErrors = () =>
      vm.$refs.settingsForm.clearFieldErrors([
        'SAML2_IDP_METADATA_URL',
        'SAML2_IDP_METADATA_XML',
        'SAML2_IDP_METADATA_CERT_VERIFY_MODE',
        'SAML2_IDP_METADATA_CACERT_CONTENT'
      ])
    return {
      sections: {
        'SettingsForm.BasicSection': {
          AUTH_SAML2: {
            ...enable,
            on: {
              change: ([enabled]) => {
                if (!enabled) clearMetadataErrors()
              }
            }
          }
        },
        'AuthServiceForm.Provider': {
          SAML2_LOGOUT_COMPLETELY: logout,
          SAML2_IDP_METADATA_SOURCE: radio(
            text('MetadataSource'),
            [
              { value: 'url', label: text('MetadataByURL') },
              { value: 'xml', label: text('MetadataByXML') }
            ],
            { on: { change: clearMetadataErrors } }
          ),
          SAML2_IDP_METADATA_URL: providerInput(vm, input, useXML, {
            label: text('IdpUrl'),
            placeholder: 'https://id.example.org/metadata.xml',
            helpText: text('MetadataHelp')
          }),
          SAML2_IDP_METADATA_CERT_VERIFY_MODE: verification({
            hidden: useXML,
            modeHelp: {
              system: vm.$t('AuthServiceForm.MetadataVerification'),
              custom_ca: vm.$t('AuthServiceForm.MetadataCustomCAHelp'),
              none: vm.$t('AuthServiceForm.MetadataIgnoreVerificationHelp')
            }
          }),
          SAML2_IDP_METADATA_CACERT_CONTENT: certificate('SAML2_IDP_METADATA_CACERT_CONTENT', {
            hidden: (values) =>
              useXML(values) || values.SAML2_IDP_METADATA_CERT_VERIFY_MODE !== 'custom_ca',
            required: true
          }),
          SAML2_IDP_METADATA_XML: providerInput(vm, input, (values) => !useXML(values), {
            label: text('IdpXML'),
            helpText: text('MetadataXMLHelp'),
            attrs: { class: 'settings-row--wide settings-row--bounded' },
            el: { type: 'textarea', rows: 5, resize: 'vertical', spellcheck: 'false' }
          })
        },
        'AuthServiceForm.ServiceProvider': {
          SAML2_SP_KEY_CONTENT: certificate('SAML2_SP_KEY_CONTENT', {
            privateKey: true,
            label: text('SPKey'),
            helpText: text('SamlKeyHelp')
          }),
          SAML2_SP_CERT_CONTENT: certificate('SAML2_SP_CERT_CONTENT', {
            label: text('SPCert'),
            helpTextFormatter: () =>
              h(
                'a',
                {
                  class: 'settings-external-link',
                  href: '/core/auth/saml2/metadata/',
                  target: '_blank',
                  rel: 'noopener noreferrer'
                },
                [h('span', text('MetadataLink'))]
              )
          }),
          SAML2_SP_ADVANCED_SETTINGS: json({
            required: false,
            helpText: vm.$t('AuthServiceForm.SamlAdvancedHelp'),
            helpDetails: vm.$t('AuthServiceForm.SamlAdvancedDetails')
          })
        },
        'AuthServiceForm.Users': {
          SAML2_RENAME_ATTRIBUTES: mapping,
          SAML2_ORG_IDS: orgs,
          AUTH_SAML2_ALWAYS_UPDATE_USER: checkbox({ helpText: text('UpdateOnLoginHelp') })
        }
      }
    }
  }
}
