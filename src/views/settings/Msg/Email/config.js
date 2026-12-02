export function fromEmailSettings(value) {
  const result = { ...value }
  // Status metadata belongs to the page adapter, never to the editable model.
  delete result.EMAIL_HOST_PASSWORD_CONFIGURED
  // Secrets are write-only drafts. Confirmed saves clear their editors without
  // retaining plaintext or treating an empty editor as a request to erase them.
  result.EMAIL_HOST_PASSWORD = ''
  result.EMAIL_CACERT_CONTENT = {
    content: '',
    filename: '',
    summary: value.EMAIL_CACERT_SUMMARY || null
  }
  if (Object.hasOwn(value, 'EMAIL_USE_SSL') || Object.hasOwn(value, 'EMAIL_USE_TLS')) {
    result.EMAIL_SECURITY_PROTOCOL = value.EMAIL_USE_SSL
      ? 'ssl'
      : value.EMAIL_USE_TLS
        ? 'tls'
        : 'none'
  }
  return result
}

export function cleanEmailDraft(values) {
  const result = { ...values }
  if (!result.EMAIL_HOST_PASSWORD) delete result.EMAIL_HOST_PASSWORD
  if (!result.EMAIL_CACERT_CONTENT?.content) delete result.EMAIL_CACERT_CONTENT
  delete result.EMAIL_CACERT_SUMMARY
  delete result.EMAIL_CACERT_FILENAME
  delete result.EMAIL_HOST_PASSWORD_CONFIGURED
  return Object.fromEntries(Object.entries(result).filter(([, value]) => value !== null))
}

export function toEmailPayload(changes, encryptCertificate = (value) => value) {
  const result = { ...changes }
  if (Object.hasOwn(result, 'EMAIL_SECURITY_PROTOCOL')) {
    result.EMAIL_USE_SSL = result.EMAIL_SECURITY_PROTOCOL === 'ssl'
    result.EMAIL_USE_TLS = result.EMAIL_SECURITY_PROTOCOL === 'tls'
    delete result.EMAIL_SECURITY_PROTOCOL
  }
  delete result.CREATE_USER_MSG
  delete result.EMAIL_HOST_PASSWORD_CONFIGURED
  if (result.EMAIL_CACERT_CONTENT && typeof result.EMAIL_CACERT_CONTENT === 'object') {
    const certificate = result.EMAIL_CACERT_CONTENT
    result.EMAIL_CACERT_CONTENT = encryptCertificate(certificate.content)
    result.EMAIL_CACERT_FILENAME = certificate.filename || ''
  }
  delete result.EMAIL_CACERT_SUMMARY
  if (Object.hasOwn(result, 'EMAIL_PORT')) result.EMAIL_PORT = String(result.EMAIL_PORT)
  return result
}

export function isEmailCertificateRequired(values) {
  return (
    values.EMAIL_PROTOCOL === 'smtp' &&
    ['ssl', 'tls'].includes(values.EMAIL_SECURITY_PROTOCOL) &&
    values.EMAIL_CERT_VERIFY_MODE === 'custom_ca'
  )
}

export function isValidEmailCertificate(value) {
  return !!(!value?.invalid && !value?.summary?.invalid && value?.summary?.certificates?.length)
}

export function emailTestSnapshot(values, recipient) {
  const fields = [
    'EMAIL_PROTOCOL',
    'EMAIL_HOST',
    'EMAIL_HOST_USER',
    'EMAIL_HOST_PASSWORD',
    'EMAIL_FROM'
  ]
  if (values.EMAIL_PROTOCOL === 'smtp') {
    fields.push('EMAIL_PORT', 'EMAIL_SECURITY_PROTOCOL')
    if (['ssl', 'tls'].includes(values.EMAIL_SECURITY_PROTOCOL)) {
      fields.push('EMAIL_CERT_VERIFY_MODE')
      if (isEmailCertificateRequired(values)) fields.push('EMAIL_CACERT_CONTENT')
    }
  }
  // getValues() supplies an isolated clone. Limit this request snapshot to the
  // active connection fields, excluding hidden SMTP values and UI metadata.
  return {
    ...Object.fromEntries(fields.map((name) => [name, values[name]])),
    EMAIL_RECIPIENT: recipient
  }
}

export function toEmailTestPayload(snapshot, encryptSecret) {
  const result = emailTestSnapshot(snapshot, snapshot.EMAIL_RECIPIENT)
  if (snapshot.EMAIL_PROTOCOL === 'smtp') {
    result.EMAIL_PORT = String(snapshot.EMAIL_PORT)
    result.EMAIL_USE_SSL = snapshot.EMAIL_SECURITY_PROTOCOL === 'ssl'
    result.EMAIL_USE_TLS = snapshot.EMAIL_SECURITY_PROTOCOL === 'tls'
  }
  delete result.EMAIL_SECURITY_PROTOCOL
  if (result.EMAIL_HOST_PASSWORD) {
    result.EMAIL_HOST_PASSWORD = encryptSecret(result.EMAIL_HOST_PASSWORD)
  } else {
    // An empty editor means reuse the saved credential, never erase it.
    delete result.EMAIL_HOST_PASSWORD
  }
  if (Object.hasOwn(result, 'EMAIL_CACERT_CONTENT')) {
    const certificate = result.EMAIL_CACERT_CONTENT
    if (certificate?.content) {
      result.EMAIL_CACERT_CONTENT = encryptSecret(certificate.content)
    } else if (isValidEmailCertificate(certificate)) {
      // The server retains the original PEM; its summary is not a request value.
      delete result.EMAIL_CACERT_CONTENT
    } else {
      result.EMAIL_CACERT_CONTENT = ''
    }
  }
  return Object.fromEntries(Object.entries(result).filter(([, value]) => value !== undefined))
}

export function emailTestErrorMessage(error, t) {
  const detail = error?.response?.data ?? error
  const message = (value) => {
    if (typeof value === 'string') return value
    if (Array.isArray(value)) return value.map(message).filter(Boolean).join('; ')
    // Validation errors may also carry fieldValue, including secret drafts.
    // Only display their message, never serialize the complete error object.
    return typeof value?.message === 'string' ? value.message : ''
  }
  if (typeof detail === 'string' || Array.isArray(detail) || detail instanceof Error) {
    return message(detail) || t('EmailSettings.TestFailed')
  }
  const labels = {
    EMAIL_PROTOCOL: 'Service',
    EMAIL_HOST: 'Host',
    EMAIL_PORT: 'Port',
    EMAIL_HOST_USER: 'Username',
    EMAIL_HOST_PASSWORD: 'Password',
    EMAIL_FROM: 'Sender',
    EMAIL_RECIPIENT: 'Recipient',
    EMAIL_SECURITY_PROTOCOL: 'Encryption',
    EMAIL_USE_SSL: 'Encryption',
    EMAIL_USE_TLS: 'Encryption',
    EMAIL_CERT_VERIFY_MODE: 'Verification',
    EMAIL_CACERT_CONTENT: 'Certificate'
  }
  const messages = Object.entries(detail || {}).flatMap(([field, value]) => {
    const text = message(value)
    if (!text) return []
    if (labels[field]) return [`${t(`EmailSettings.${labels[field]}`)}: ${text}`]
    return ['detail', 'error', 'non_field_errors', 'message'].includes(field) ? [text] : []
  })
  return messages.join('; ') || t('EmailSettings.TestFailed')
}

export function textField(t, label, max, extra = {}) {
  return {
    label,
    rules: [
      {
        trigger: 'blur',
        validator: (_rule, value, callback) =>
          callback(
            Array.from(String(value ?? '')).length <= max
              ? undefined
              : new Error(t('SettingsForm.MaxLength', { max }))
          )
      }
    ],
    ...extra,
    el: { ...extra.el, maxlength: max }
  }
}
