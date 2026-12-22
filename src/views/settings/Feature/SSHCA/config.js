import { isValidIPNetwork } from '@/utils/ip'
import { encryptPassword } from '@/utils/secure'

export const settingsUrl = '/api/v1/settings/setting/?category=ssh_ca'
export const certificateField = 'SSH_CA_OPENBAO_CACERT_CONTENT'
export const verificationField = 'SSH_CA_OPENBAO_CERT_VERIFY_MODE'
export const usesCustomCA = (values) => values[verificationField] === 'custom_ca'
export const numericFields = ['SSH_CA_OPENBAO_TIMEOUT', 'SSH_CA_OPENBAO_TTL']
export const formSections = [
  { id: 'basic', title: 'SettingsForm.BasicSection', fields: ['SSH_CA_ENABLED'] },
  {
    id: 'connection',
    title: 'SSHCAConnectionSettings',
    fields: [
      'SSH_CA_OPENBAO_ADDR',
      'SSH_CA_OPENBAO_TOKEN',
      'SSH_CA_OPENBAO_TIMEOUT',
      verificationField,
      certificateField
    ]
  },
  {
    id: 'policy',
    title: 'SSHCASigningPolicy',
    fields: ['SSH_CA_OPENBAO_MOUNT_POINT', 'SSH_CA_OPENBAO_ROLE', 'SSH_CA_OPENBAO_TTL']
  },
  {
    id: 'network',
    title: 'SSHCANetworkRestriction',
    fields: ['SSH_CA_OPENBAO_SOURCE_ADDRESS']
  }
]
export const fieldNames = formSections.flatMap((section) => section.fields)

export function isValidAddress(value) {
  if (!/^https?:\/\/[\x21-\x7e]+$/i.test(value)) return false
  try {
    const url = new URL(value)
    return !!url.hostname && !url.search && !url.hash
  } catch {
    return false
  }
}

export function isValidSources(value) {
  return value.split(',').every((cidr) => isValidIPNetwork(cidr.trim(), { strict: false }))
}

export function readDraft(response) {
  const {
    SSH_CA_OPENBAO_CACERT_SUMMARY: summary,
    SSH_CA_OPENBAO_VERIFY_TLS: verify,
    ...fields
  } = response
  return {
    ...fields,
    [verificationField]:
      fields[verificationField] || (verify === false ? 'none' : summary ? 'custom_ca' : 'system'),
    SSH_CA_OPENBAO_TOKEN: '',
    [certificateField]: { content: '', filename: '', summary: summary || null }
  }
}

// Connection tests use the draft. PATCH only supplies changed fields.
// A blank credential retains the saved value in both cases.
export function toPayload(values) {
  const data = Object.fromEntries(
    fieldNames.filter((key) => Object.hasOwn(values, key)).map((key) => [key, values[key]])
  )
  for (const field of numericFields) {
    if (Object.hasOwn(data, field)) data[field] = Number(data[field])
  }
  const pem = data[certificateField]?.content
  if (pem && (!Object.hasOwn(data, verificationField) || usesCustomCA(data))) {
    data[certificateField] = encryptPassword(pem)
  } else delete data[certificateField]
  if (data.SSH_CA_OPENBAO_TOKEN) {
    data.SSH_CA_OPENBAO_TOKEN = encryptPassword(data.SSH_CA_OPENBAO_TOKEN)
  } else delete data.SSH_CA_OPENBAO_TOKEN
  return data
}
