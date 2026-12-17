import { encryptPassword } from '@/utils/secure'

const keycloakSettings = [
  'AUTH_OPENID',
  'AUTH_OPENID_KEYCLOAK',
  'AUTH_OPENID_SERVER_URL',
  'AUTH_OPENID_REALM_NAME'
]

// The form edits JSON as text, stores certificate metadata separately from
// new PEM data and never echoes write-only values into a saved draft.
export function readDraft(response, form) {
  const draft = { ...response }
  for (const key of form.secretFields) {
    draft[key] = ''
    delete draft[key + '_CONFIGURED']
  }
  for (const key of form.orgFields) draft[key] = response[key] || []
  for (const key of form.certificateFields) {
    const summary = key.replace(/_CONTENT$/, '_SUMMARY')
    // Older SAML and OAuth servers expose only a configured flag for a saved CA.
    const configured = key.replace(/_CONTENT$/, '_CONFIGURED')
    const saved = response[summary] || (response[configured] ? { configuredOnly: true } : null)
    draft[key] = { content: '', filename: '', summary: saved }
    delete draft[summary]
    delete draft[configured]
  }
  if (form.category === 'oauth2') {
    const { groups, ...mapping } = response.AUTH_OAUTH2_USER_ATTR_MAP || {}
    draft.OAUTH2_GROUP_ATTRIBUTE = typeof groups === 'string' ? groups : ''
    draft.AUTH_OAUTH2_USER_ATTR_MAP = mapping
  }
  if (form.category === 'saml2' && !draft.SAML2_IDP_METADATA_SOURCE) {
    // Legacy configurations try the URL first, falling back to the inline XML.
    draft.SAML2_IDP_METADATA_SOURCE =
      !draft.SAML2_IDP_METADATA_URL?.trim() && draft.SAML2_IDP_METADATA_XML?.trim() ? 'xml' : 'url'
  }
  for (const key of form.jsonFields) {
    if (typeof draft[key] !== 'string') draft[key] = JSON.stringify(draft[key] ?? {}, null, 2)
  }
  return draft
}

export function toPayload(changes, form, current) {
  const payload = { ...changes }
  for (const key of form.secretFields) if (!payload[key]) delete payload[key]
  for (const key of form.numericFields) {
    if (Object.hasOwn(payload, key)) payload[key] = Number(payload[key])
  }
  for (const key of form.jsonFields) {
    if (Object.hasOwn(payload, key)) payload[key] = JSON.parse(payload[key].trim() || '{}')
  }
  for (const key of form.certificateFields) {
    const content = payload[key]?.content
    if (!content) delete payload[key]
    // SP key and certificate are write-only CharFields. All other certificate
    // fields use Core's session-encrypted serializer.
    else payload[key] = key.startsWith('SAML2_SP_') ? content : encryptPassword(content)
  }
  if (form.category === 'cas') {
    const mapping = payload.CAS_RENAME_ATTRIBUTES ?? JSON.parse(current.CAS_RENAME_ATTRIBUTES)
    payload.CAS_USERNAME_ATTRIBUTE = Object.keys(mapping).find((key) => mapping[key] === 'username')
    payload.CAS_APPLY_ATTRIBUTES_TO_USER = true
  }
  if (
    form.category === 'saml2' &&
    Object.keys(payload).some((key) => key.startsWith('SAML2_IDP_METADATA_'))
  ) {
    // Persist the selected source even when it was inferred from an older configuration.
    payload.SAML2_IDP_METADATA_SOURCE = current.SAML2_IDP_METADATA_SOURCE
  }
  // Core derives Keycloak endpoints from persisted settings, including any
  // values that were previously only present as configuration defaults.
  if (
    form.category === 'oidc' &&
    current.AUTH_OPENID &&
    current.AUTH_OPENID_KEYCLOAK &&
    keycloakSettings.some((name) => Object.hasOwn(changes, name))
  ) {
    for (const name of keycloakSettings) payload[name] ??= current[name]
  }
  if (
    form.category === 'oauth2' &&
    ('OAUTH2_GROUP_ATTRIBUTE' in payload || 'AUTH_OAUTH2_USER_ATTR_MAP' in payload)
  ) {
    const mapping = JSON.parse(current.AUTH_OAUTH2_USER_ATTR_MAP)
    const groups = current.OAUTH2_GROUP_ATTRIBUTE?.trim()
    delete mapping.groups
    if (groups) mapping.groups = groups
    payload.AUTH_OAUTH2_USER_ATTR_MAP = mapping
    delete payload.OAUTH2_GROUP_ATTRIBUTE
  }
  return payload
}
