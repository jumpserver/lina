import JsonEditor from '@/components/Form/FormFields/JsonEditor.vue'
import {
  SettingsDescription,
  SettingsInput,
  SettingsPasswordInput,
  SettingsSelect,
  createSettingsNumberField
} from '@/components/Settings'
import { encryptPassword } from '@/utils/secure'
import SmsTest from './SmsTest.vue'

const providers = {
  alibaba: {
    title: 'AlibabaCloud',
    basic: ['ALIBABA_ACCESS_KEY_ID', 'ALIBABA_ACCESS_KEY_SECRET'],
    template: ['ALIBABA_VERIFY_SIGN_NAME', 'ALIBABA_VERIFY_TEMPLATE_CODE'],
    secret: 'ALIBABA_ACCESS_KEY_SECRET'
  },
  tencent: {
    title: 'TencentCloud',
    basic: ['TENCENT_SECRET_ID', 'TENCENT_SECRET_KEY', 'TENCENT_SDKAPPID'],
    template: ['TENCENT_VERIFY_SIGN_NAME', 'TENCENT_VERIFY_TEMPLATE_CODE'],
    secret: 'TENCENT_SECRET_KEY'
  },
  huawei: {
    title: 'HuaweiCloud',
    basic: ['HUAWEI_APP_KEY', 'HUAWEI_APP_SECRET', 'HUAWEI_SMS_ENDPOINT'],
    template: ['HUAWEI_SIGN_CHANNEL_NUM', 'HUAWEI_VERIFY_SIGN_NAME', 'HUAWEI_VERIFY_TEMPLATE_CODE'],
    secret: 'HUAWEI_APP_SECRET'
  },
  cmpp2: {
    title: 'CMPP2',
    basic: [
      'CMPP2_HOST',
      'CMPP2_PORT',
      'CMPP2_SP_ID',
      'CMPP2_SP_SECRET',
      'CMPP2_SRC_ID',
      'CMPP2_SERVICE_ID'
    ],
    template: ['CMPP2_VERIFY_SIGN_NAME', 'CMPP2_VERIFY_TEMPLATE_CODE'],
    secret: 'CMPP2_SP_SECRET'
  },
  custom: {
    title: 'SMSSettings.CustomHTTP',
    basic: ['CUSTOM_SMS_URL', 'CUSTOM_SMS_REQUEST_METHOD', 'CUSTOM_SMS_API_PARAMS']
  },
  custom_file: { title: 'SMSSettings.CustomFile', basic: [] }
}

export const providerIds = Object.keys(providers)

export function getProvider(backend) {
  return Object.hasOwn(providers, backend) ? providers[backend] : null
}

export function readDraft(response) {
  const draft = { ...response }
  if (Object.hasOwn(response, 'CUSTOM_SMS_API_PARAMS')) {
    draft.CUSTOM_SMS_API_PARAMS = JSON.stringify(response.CUSTOM_SMS_API_PARAMS, null, 2)
  }
  return draft
}

function parseParams(text) {
  const params = JSON.parse(text)
  if (
    !params ||
    Array.isArray(params) ||
    typeof params !== 'object' ||
    Object.values(params).some((value) => typeof value !== 'string')
  ) {
    throw new TypeError('Invalid SMS parameter mapping')
  }
  return params
}

export function toPayload(values, secret) {
  const payload = { ...values }
  if (secret && Object.hasOwn(payload, secret)) {
    if (payload[secret]) payload[secret] = encryptPassword(payload[secret])
    else delete payload[secret]
  }
  if (Object.hasOwn(payload, 'CUSTOM_SMS_API_PARAMS')) {
    payload.CUSTOM_SMS_API_PARAMS = parseParams(payload.CUSTOM_SMS_API_PARAMS)
  }
  if (Object.hasOwn(payload, 'SMS_TEST_PHONE')) {
    const phone = payload.SMS_TEST_PHONE
    payload.SMS_TEST_PHONE = phone?.phone ? phone.code + phone.phone : ''
  }
  if (Object.hasOwn(payload, 'CMPP2_PORT')) payload.CMPP2_PORT = Number(payload.CMPP2_PORT)
  if (Object.hasOwn(payload, 'SMS_CODE_LENGTH')) {
    payload.SMS_CODE_LENGTH = Number(payload.SMS_CODE_LENGTH)
  }
  return payload
}

export function createProviderFields(backend, t, secrets) {
  const { basic, template = [], secret } = getProvider(backend)
  const fieldsMeta = Object.fromEntries(
    [...basic, ...template].map((name) => [
      name,
      {
        component: SettingsInput,
        attrs: { class: 'settings-row--bounded' },
        el: { type: 'text' },
        helpTextAsTip: false,
        helpTextAsPlaceholder: false
      }
    ])
  )
  if (secret) {
    fieldsMeta[secret] = {
      component: SettingsPasswordInput,
      attrs: { class: 'settings-row--bounded' },
      trim: false,
      helpText: t('SMSSettings.SecretHelp'),
      el: secrets.props(secret, t('SecretKey'))
    }
  }
  if (backend === 'cmpp2') {
    fieldsMeta.CMPP2_PORT = createSettingsNumberField(
      { min: 1, max: 65535, showControls: false, width: 'calc(10ch + 24px)' },
      t('EmailSettings.PortInvalid')
    )
  }
  if (backend === 'custom') {
    const methods = ['get', 'post'].map((value) => ({ value, label: value.toUpperCase() }))
    fieldsMeta.CUSTOM_SMS_REQUEST_METHOD = {
      type: 'select',
      component: SettingsSelect,
      options: methods,
      el: { options: methods, style: { minWidth: 'min(120px, 100%)' } }
    }
    fieldsMeta.CUSTOM_SMS_API_PARAMS = {
      component: JsonEditor,
      trim: false,
      attrs: { class: 'settings-row--wide settings-row--bounded' },
      el: { rawText: true, lineWrapping: true, settingsStyle: true },
      helpText: t('SMSSettings.ParamsHelp', { phones: '{phone_numbers}', code: '{code}' }),
      rules: [
        {
          trigger: 'blur',
          validator(_rule, value, callback) {
            try {
              parseParams(value)
            } catch {
              return callback(new Error(t('SMSSettings.ParamsInvalid')))
            }
            callback()
          }
        }
      ]
    }
  }
  if (backend === 'custom_file') {
    const script = {
      path: 'data/sms/main.py',
      entry: 'send_sms(phone_numbers, template_param, **kwargs)',
      checksum: 'SMS_CUSTOM_FILE_MD5'
    }
    fieldsMeta.customFileInstructions = {
      component: SettingsDescription,
      label: '',
      persist: false,
      el: {
        notice: true,
        text: t('SMSSettings.CustomFileInstructions', script),
        highlights: Object.values(script)
      }
    }
  }
  for (const meta of Object.values(fieldsMeta)) {
    meta.hidden = (values) => values.SMS_BACKEND !== backend
  }
  return { template, fieldsMeta }
}

export function createSmsTestField(t) {
  return {
    component: SmsTest,
    type: 'sms-test',
    label: t('SMSSettings.Recipient'),
    attrs: { class: 'settings-row--bounded' },
    el: { getProvider, buildPayload: toPayload }
  }
}
