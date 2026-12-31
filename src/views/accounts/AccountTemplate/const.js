import { getUuidUpdateFromUrl } from '@/utils/common/index'
import { PasswordRule, UpdateToken, UploadSecret } from '@/components/Form/FormFields'
import Select2 from '@/components/Form/FormFields/Select2'
import AutomationParams from '@/components/Apps/AutomationParams'
import { getSecretTypeOptions } from '@/components/Apps/AccountCreateUpdateForm/const'
import i18n from '@/i18n/i18n'
import { ref } from 'vue'
import SshKeyRules from './SshKeyRules.vue'
import { encryptPassword } from '@/utils/secure'

const typedSecretFields = new Set(['ssh_key', 'token', 'access_key', 'api_key'])

export function cleanTemplateForm(value) {
  const isRandomSecret = value.secret_strategy === 'random'
  const typedSecretField = typedSecretFields.has(value.secret_type) ? value.secret_type : null

  if (isRandomSecret) {
    delete value.secret
  } else if (typedSecretField) {
    value.secret = value[typedSecretField]
  }

  typedSecretFields.forEach((field) => delete value[field])

  if (value.secret) {
    value.secret = encryptPassword(value.secret)
  } else {
    delete value.secret
  }

  if (value.secret_type !== 'ssh_key' || isRandomSecret) {
    delete value.passphrase
  }
  if (value.secret_type !== 'password' || !isRandomSecret) {
    delete value.password_rules
  }

  if (value.secret_type !== 'ssh_key' || !isRandomSecret) {
    delete value.ssh_key_rules
  } else if (!value.ssh_key_rules?.algorithm) {
    value.ssh_key_rules = { algorithm: 'rsa', bits: 2048 }
  }

  delete value.is_sync_account
  return value
}

export const templateFields = (vm) => {
  return [
    [vm.$t('Basic'), ['name', 'username', 'privileged', 'su_from']],
    [
      vm.$t('Secret'),
      [
        'secret_type',
        'secret_strategy',
        'password_rules',
        'ssh_key_rules',
        'secret',
        'ssh_key',
        'token',
        'access_key',
        'passphrase',
        'api_key'
      ]
    ],
    [vm.$t('AutoPush'), ['auto_push', 'platforms', 'push_params']],
    [vm.$t('Other'), ['comment']]
  ]
}

export const templateFieldsMeta = (vm) => {
  const id = getUuidUpdateFromUrl(vm.$route.path)
  const platformIds = ref([])
  const canRandomSecretTypes = ['password', 'ssh_key']
  const autoPushEl = { disabled: false }
  return {
    su_from: {
      component: Select2,
      hidden: (formValue) => formValue.secret_type === 'ssh_certificate',
      el: {
        multiple: false,
        clearable: true,
        ajax: {
          url: `/api/v1/accounts/account-templates/su-from-account-templates/?${
            id ? 'template_id=' + id : ''
          }`,
          transformOption: (item) => {
            return { label: `${item.name}(${item.username})`, value: item.id }
          }
        }
      }
    },
    secret_type: {
      type: 'radio-group',
      options: getSecretTypeOptions(vm),
      on: {
        change: ([event], updateForm) => {
          if (!canRandomSecretTypes.includes(event)) {
            updateForm({ secret_strategy: 'specific' })
            updateForm({ auto_push: false })
            autoPushEl.disabled = true
          } else {
            autoPushEl.disabled = false
          }
          if (event === 'ssh_certificate') {
            updateForm({ su_from: null })
          }
        }
      }
    },
    secret_strategy: {
      hidden: (formValue) => {
        return !canRandomSecretTypes.includes(formValue.secret_type)
      }
    },
    secret: {
      label: vm.$t('Password'),
      component: UpdateToken,
      hidden: (formValue) => {
        return formValue.secret_type !== 'password' || formValue.secret_strategy === 'random'
      }
    },
    ssh_key: {
      label: vm.$t('PrivateKey'),
      el: {
        type: 'textarea',
        rows: 4
      },
      component: UploadSecret,
      hidden: (formValue) =>
        formValue.secret_type !== 'ssh_key' || formValue.secret_strategy === 'random'
    },
    passphrase: {
      label: vm.$t('Passphrase'),
      component: UpdateToken,
      hidden: (formValue) =>
        formValue.secret_type !== 'ssh_key' || formValue.secret_strategy === 'random'
    },
    token: {
      label: vm.$t('Token'),
      el: {
        type: 'textarea',
        rows: 4
      },
      hidden: (formValue) =>
        formValue.secret_type !== 'token' || formValue.secret_strategy === 'random'
    },
    access_key: {
      label: vm.$t('AccessKey'),
      el: {
        type: 'textarea',
        rows: 4
      },
      hidden: (formValue) =>
        formValue.secret_type !== 'access_key' || formValue.secret_strategy === 'random'
    },
    api_key: {
      label: vm.$t('ApiKey'),
      el: {
        type: 'textarea',
        rows: 4
      },
      hidden: (formValue) =>
        formValue.secret_type !== 'api_key' || formValue.secret_strategy === 'random'
    },
    ssh_key_rules: {
      component: SshKeyRules,
      el: { originalRules: null },
      label: vm.$t('SettingsPrivateKey.Algorithm'),
      hidden: ({ secret_strategy, secret_type }) =>
        secret_strategy !== 'random' || secret_type !== 'ssh_key'
    },
    password_rules: {
      component: PasswordRule,
      label: i18n.t('PasswordRule'),
      hidden: ({ secret_strategy, secret_type }) =>
        secret_strategy === 'specific' || secret_type !== 'password'
    },
    platforms: {
      el: {
        multiple: true,
        ajax: {
          url: `/api/v1/assets/platforms/`,
          transformOption: (item) => {
            return { label: item.name, value: item.id }
          }
        }
      },
      on: {
        input: ([event], updateForm) => {
          platformIds.value.splice(0, platformIds.value.length, ...event)
        }
      },
      hidden: (formValue) => {
        return !formValue['auto_push']
      }
    },
    auto_push: {
      el: autoPushEl
    },
    push_params: {
      component: AutomationParams,
      el: {
        platforms: platformIds.value,
        method: 'push_account_method'
      },
      hidden: (formValue) => {
        return !formValue['auto_push']
      }
    }
  }
}
