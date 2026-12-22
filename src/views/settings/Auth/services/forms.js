import { markRaw } from 'vue'
import JsonEditor from '@/components/Form/FormFields/JsonEditor.vue'
import { SettingsNumberInput, SettingsPasswordInput } from '@/components/Settings'
import TicketConnection from './TicketConnection.vue'
import UKeyCertificateAlgorithm from './UKeyCertificateAlgorithm.vue'
import { createFields } from './fields'
import { federatedForms } from './federation'

function collaboration({ enable, checkbox, input, secret, mapping, orgs, t }, provider, ids, keys) {
  const approval = provider + '_TICKET_APPROVAL'
  const hidden = (values) => !values[approval]
  const connectionFields = {
    WECOM: { WECOM_BOT_ID: input({ hidden }), WECOM_BOT_SECRET: secret({ hidden }) },
    SLACK: { SLACK_APP_TOKEN: secret({ hidden }) },
    DINGTALK: { DINGTALK_CARD_TEMPLATE_ID: input({ hidden }) }
  }
  const help = {
    WECOM: t('TicketConnection.WeComHelp'),
    FEISHU: t('TicketConnection.FeishuHelp'),
    LARK: t('TicketConnection.FeishuHelp'),
    SLACK: t('TicketConnection.SlackHelp'),
    DINGTALK: t('TicketConnection.DingTalkHelp')
  }
  const credentials = {
    ...Object.fromEntries(ids.map((name) => [name, input({ required: true })])),
    ...Object.fromEntries(keys.map((name) => [name, secret()]))
  }
  return {
    testFields: Object.keys(credentials),
    sections: {
      'SettingsForm.BasicSection': { ['AUTH_' + provider]: enable },
      AuthSettings: credentials,
      'TicketConnection.Section': {
        [approval]: checkbox({ helpText: help[provider] }),
        ...connectionFields[provider],
        TICKET_CONNECTION: {
          hidden,
          persist: false,
          component: TicketConnection,
          label: t('TicketConnection.Status'),
          el: {}
        }
      },
      'AuthServiceForm.Users': {
        [provider + '_RENAME_ATTRIBUTES']: mapping,
        [provider + '_ORG_IDS']: orgs
      }
    }
  }
}

const forms = {
  ...federatedForms,
  WeCom: (f) => collaboration(f, 'WECOM', ['WECOM_CORPID', 'WECOM_AGENTID'], ['WECOM_SECRET']),
  DingTalk: (f) =>
    collaboration(f, 'DINGTALK', ['DINGTALK_AGENTID', 'DINGTALK_APPKEY'], ['DINGTALK_APPSECRET']),
  FeiShu: (f) => collaboration(f, 'FEISHU', ['FEISHU_APP_ID'], ['FEISHU_APP_SECRET']),
  Lark: (f) => collaboration(f, 'LARK', ['LARK_APP_ID'], ['LARK_APP_SECRET']),
  Slack: (f) =>
    collaboration(f, 'SLACK', ['SLACK_CLIENT_ID'], ['SLACK_CLIENT_SECRET', 'SLACK_BOT_TOKEN']),
  CAS({ enable, input, logout, select, text, mapping, orgs }) {
    return {
      sections: {
        'SettingsForm.BasicSection': { AUTH_CAS: enable },
        AuthSettings: {
          CAS_SERVER_URL: input({
            label: text('ServerURL'),
            placeholder: 'https://cas.example.org/cas/'
          }),
          CAS_ROOT_PROXIED_AS: input({
            label: text('ProxyURL'),
            helpText: text('ProxyHelp'),
            placeholder: window.location.origin
          }),
          CAS_VERSION: select(
            [1, 2, 3].map((value) => ({ value, label: String(value) })),
            { style: { minWidth: 'min(80px, 100%)' } }
          ),
          CAS_LOGOUT_COMPLETELY: logout
        },
        'AuthServiceForm.Users': {
          CAS_RENAME_ATTRIBUTES: {
            ...mapping,
            helpDetails: text('CASMappingDetails', { example: '{"cas:user": "username"}' })
          },
          CAS_ORG_IDS: orgs
        }
      }
    }
  },
  Passkey({ enable, input, text }) {
    return {
      sections: {
        'SettingsForm.BasicSection': {
          AUTH_PASSKEY: { ...enable, helpText: text('PasskeyHelp') }
        },
        SiteInfo: {
          FIDO_SERVER_ID: input({
            label: text('PasskeyDomain'),
            placeholder: window.location.hostname,
            helpText: text('PasskeyDomainHelp'),
            helpDetails: text('PasskeyDomainDetails')
          }),
          FIDO_SERVER_NAME: input({
            required: true,
            label: text('PasskeyName'),
            helpText: text('PasskeyNameHelp')
          })
        }
      }
    }
  },
  Radius({ t, text, enable, input, number, secret, checkbox, orgs }) {
    return {
      sections: {
        'SettingsForm.BasicSection': { AUTH_RADIUS: enable },
        AuthSettings: {
          RADIUS_SERVER: input({ placeholder: 'radius.example.org' }),
          RADIUS_PORT: number(1, 65535),
          RADIUS_SECRET: secret({ label: text('SharedSecret') })
        },
        OverviewMFA: {
          OTP_IN_RADIUS: checkbox({ label: text('RadiusOTP'), helpText: text('RadiusOTPHelp') }),
          RADIUS_PUSH_ENABLED: checkbox({
            label: text('RadiusPush'),
            helpText: text('RadiusPushHelp')
          }),
          RADIUS_PUSH_TRIGGER: input({
            label: text('PushTrigger'),
            helpText: text('PushTriggerHelp'),
            trim: false
          }),
          RADIUS_PUSH_TIMEOUT: number(5, 120, text('PushTimeout'), t('SecurityAuthLayout.Seconds'))
        },
        'AuthServiceForm.Users': { RADIUS_ORG_IDS: orgs }
      }
    }
  },
  UKey({ t, text, enable, checkbox, number, secret, certificate }) {
    const hidden = (values) => !values.AUTH_UKEY_ENROLL_ENABLED
    return {
      sections: {
        'SettingsForm.BasicSection': { AUTH_UKEY: enable },
        AuthSettings: {
          AUTH_UKEY_CHALLENGE_TTL: number(
            60,
            3600,
            text('ChallengeTTL'),
            t('SecurityAuthLayout.Seconds')
          ),
          AUTH_UKEY_DEFAULT_PIN: secret({
            rules: [{ min: 4, max: 32, message: text('SecretLength'), trigger: 'blur' }]
          })
        },
        Enrollment: {
          AUTH_UKEY_ENROLL_ENABLED: checkbox({ label: text('Enrollment') }),
          AUTH_UKEY_CA_CERT_ALGORITHM: {
            component: UKeyCertificateAlgorithm,
            hidden,
            persist: false
          },
          AUTH_UKEY_CA_CERT_CONTENT: certificate('AUTH_UKEY_CA_CERT_CONTENT', { hidden }),
          AUTH_UKEY_CA_KEY_CONTENT: certificate('AUTH_UKEY_CA_KEY_CONTENT', {
            label: text('CAKey'),
            privateKey: true,
            hidden
          }),
          AUTH_UKEY_CA_KEY_PASS: secret({ hidden }),
          AUTH_UKEY_ENROLL_VALIDITY_DAYS: {
            ...number(1, undefined, text('Validity'), t('Days')),
            hidden
          }
        }
      }
    }
  }
}

export function getServiceDefinition(vm) {
  return forms[vm.service.name](createFields(vm), vm)
}

export function createServiceForm(vm) {
  const { name } = vm.service
  const { sections, testFields = [] } = getServiceDefinition(vm)
  const fieldsMeta = Object.assign({}, ...Object.values(sections))
  for (const [key, meta] of Object.entries(fieldsMeta)) {
    meta.preserveLabelCase = true
    meta.helpTextAsTip = false
    meta.helpTextAsPlaceholder = false
    if (meta.type === 'checkbox') {
      const id = vm.formId + '-' + key
      meta.attrs = { class: 'settings-row--inline-checkbox', for: id }
      meta.el = { id }
    }
    if (meta.component === SettingsPasswordInput) {
      Object.assign(meta.el, {
        field: key,
        configured: () => vm.configuredSecrets[key] === true,
        clearHelp: vm.$t('AuthServiceForm.ClearCredentialHelp'),
        clearFailedMessage: vm.$t('AuthServiceForm.ClearCredentialFailed'),
        clearPassword: (context) => vm.clearSecret(key, context)
      })
    }
    if (key === 'TICKET_CONNECTION') {
      meta.el.getStatus = () => vm.connectionStatus
      meta.el.refresh = async () => {
        const saved = await vm.$axios.get(vm.form.url, { disableFlashErrorMsg: true })
        return saved.TICKET_CONNECTION
      }
    }
    if (meta.component) markRaw(meta.component)
  }
  const formSections = Object.entries(sections).map(([title, fields]) => ({
    id: name + '-' + title,
    title,
    fields: Object.keys(fields)
  }))
  const all = Object.keys(fieldsMeta)
  const category = name.toLowerCase()
  return {
    url: '/api/v1/settings/setting/?category=' + category,
    category,
    testFields,
    fields: [['', all, { subgroup: true, compact: true, formCard: true, formSections }]],
    fieldsMeta,
    numericFields: all.filter((key) => fieldsMeta[key].component === SettingsNumberInput),
    jsonFields: all.filter((key) => fieldsMeta[key].component === JsonEditor),
    secretFields: all.filter((key) => fieldsMeta[key].component === SettingsPasswordInput),
    certificateFields: all.filter((key) => fieldsMeta[key].type === 'certificate'),
    orgFields: all.filter((key) => key.endsWith('_ORG_IDS'))
  }
}
