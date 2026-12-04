import i18n from '@/i18n/i18n'

export const accountMatchOptions = () => [
  { value: 'exact', label: i18n.t('ChangeSecretMatchExact') },
  { value: 'exclude', label: i18n.t('ExcludeAccount') },
  { value: 'regex', label: i18n.t('ChangeSecretMatchInclude') },
  { value: 'regex_exclude', label: i18n.t('ChangeSecretMatchExclude') }
]

export const accountMatchLabel = (mode) =>
  accountMatchOptions().find((item) => item.value === (mode?.value || mode || 'exact'))?.label

export const accountLabel = (item) =>
  typeof item === 'string' ? item : `${item.username}@${item.asset}`
