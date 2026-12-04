import i18n from '@/i18n/i18n'
import { PasswordRule, Select2, UpdateToken, UploadSecret } from '@/components/Form/FormFields'
import AccountMatchInput from './AccountMatchInput.vue'
import { accountMatchOptions } from './accountMatch'
import { periodicMeta } from '@/components/const'

export const getAccountMatchFields = (operation) => {
  const verify = operation === 'verify-account'
  const hidden = (values) => verify && !values.test_accounts
  return {
    account_match_mode: {
      type: 'select',
      label: i18n.t('ChangeSecretMatchMode'),
      options: accountMatchOptions(),
      el: { clearable: false },
      hidden,
      on: { change: (_, updateForm) => updateForm({ accounts: [] }) }
    },
    accounts: {
      label: i18n.t('Accounts'),
      component: AccountMatchInput,
      el: { operation },
      hidden,
      rules: verify
        ? [{ required: false }]
        : [{ type: 'array', required: true, min: 1, message: i18n.t('Required') }],
      helpText: operation === 'change-secret' ? i18n.t('ChangeSecretAccountHelpText') : ''
    }
  }
}

export const getChangeSecretFields = (operation = 'change-secret') => {
  return {
    secret_type: {
      type: 'radio-group',
      options: []
    },
    secret_strategy: {
      type: 'radio-group',
      options: [],
      label: i18n.t('PasswordStrategy'),
      on: ([value], updateForm) => {}
    },
    secret: {
      el: {
        autocomplete: 'new-password',
        showPassword: true
      },
      label: i18n.t('Password'),
      hidden: ({ secret_strategy, secret_type }) => {
        return secret_strategy !== 'specific' || secret_type !== 'password'
      }
    },
    ssh_key: {
      label: i18n.t('PrivateKey'),
      component: UploadSecret,
      el: {
        rows: 4
      },
      hidden: ({ secret_strategy, secret_type }) =>
        secret_strategy !== 'specific' || secret_type !== 'ssh_key'
    },
    ssh_key_change_strategy: {
      type: 'radio-group',
      options: [],
      hidden: ({ secret_strategy, secret_type }) => secret_type !== 'ssh_key'
    },
    passphrase: {
      label: i18n.t('Passphrase'),
      component: UpdateToken,
      hidden: ({ secret_strategy, secret_type }) => {
        return secret_strategy !== 'specific' || secret_type !== 'ssh_key'
      }
    },
    password_rules: {
      component: PasswordRule,
      label: i18n.t('PasswordRule'),
      hidden: ({ secret_strategy, secret_type }) =>
        secret_strategy === 'specific' || secret_type !== 'password'
    },
    pre_notify: {
      label: i18n.t('Pre Recipient'),
      component: Select2,
      el: {
        value: [],
        ajax: {
          url: '/api/v1/users/users/?fields_size=mini',
          transformOption: (item) => {
            return { label: item.name + '(' + item.username + ')', value: item.id }
          }
        }
      }
    },
    post_notify: {
      label: i18n.t('Post Recipient'),
      component: Select2,
      el: {
        value: [],
        ajax: {
          url: '/api/v1/users/users/?fields_size=mini',
          transformOption: (item) => {
            return { label: item.name + '(' + item.username + ')', value: item.id }
          }
        }
      }
    },
    ...periodicMeta,
    ...getAccountMatchFields(operation)
  }
}

export default getChangeSecretFields
