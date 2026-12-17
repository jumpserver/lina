import { encryptPassword } from '@/utils/secure'

export const settingsUrl = '/api/v1/settings/setting/?category=vault&provider=active'
export const certificateField = 'VAULT_OPENBAO_CACERT_CONTENT'

const providers = {
  openbao: {
    name: 'OpenBao',
    secret: 'VAULT_OPENBAO_TOKEN',
    fields: [
      'VAULT_OPENBAO_ADDR',
      'VAULT_OPENBAO_TOKEN',
      'VAULT_OPENBAO_MOUNT_POINT',
      'VAULT_OPENBAO_TIMEOUT',
      'VAULT_OPENBAO_VERIFY_TLS',
      certificateField
    ]
  },
  hcp: {
    name: 'HashiCorp Vault',
    secret: 'VAULT_HCP_TOKEN',
    fields: ['VAULT_HCP_HOST', 'VAULT_HCP_TOKEN', 'VAULT_HCP_MOUNT_POINT']
  },
  azure: {
    name: 'Azure Key Vault',
    secret: 'VAULT_AZURE_CLIENT_SECRET',
    fields: [
      'VAULT_AZURE_HOST',
      'VAULT_AZURE_TENANT_ID',
      'VAULT_AZURE_CLIENT_ID',
      'VAULT_AZURE_CLIENT_SECRET'
    ]
  },
  aws: {
    name: 'AWS Secrets Manager',
    secret: 'VAULT_AWS_ACCESS_SECRET_KEY',
    fields: ['VAULT_AWS_REGION_NAME', 'VAULT_AWS_ACCESS_KEY_ID', 'VAULT_AWS_ACCESS_SECRET_KEY']
  }
}

export const providerOptions = Object.entries(providers).map(([value, { name: label }]) => ({
  value,
  label,
  disabled: true
}))

export function getProvider(backend) {
  return Object.hasOwn(providers, backend) ? providers[backend] : null
}

export function readDraft(response, provider) {
  const draft = { ...response }
  if (provider) draft[provider.secret] = ''
  if (provider?.fields.includes(certificateField)) {
    draft[certificateField] = {
      content: '',
      filename: '',
      summary: response.VAULT_OPENBAO_CACERT_SUMMARY || null
    }
    delete draft.VAULT_OPENBAO_CACERT_SUMMARY
  }
  return draft
}

// The test endpoint takes the current provider draft. Saving passes only changed fields.
export function toPayload(values, provider) {
  const data = Object.fromEntries(
    Object.entries(values).filter(
      ([key]) => key === 'HISTORY_ACCOUNT_CLEAN_LIMIT' || provider?.fields.includes(key)
    )
  )
  if (provider && Object.hasOwn(data, provider.secret)) {
    if (data[provider.secret]) data[provider.secret] = encryptPassword(data[provider.secret])
    else delete data[provider.secret]
  }
  if (Object.hasOwn(data, certificateField)) {
    const pem = data[certificateField]?.content
    if (pem && values.VAULT_OPENBAO_VERIFY_TLS !== false) {
      data[certificateField] = encryptPassword(pem)
    } else delete data[certificateField]
  }
  return data
}
