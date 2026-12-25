// LDAPS is encoded in the URI. StartTLS uses a separate flag on an ldap:// connection.
export function transportForUri(uri, current) {
  if (/^ldaps:\/\//i.test(uri?.trim())) return 'ldaps'
  if (/^ldap:\/\//i.test(uri?.trim()) && current === 'ldaps') return 'none'
  return current
}

export function uriForTransport(uri, transport) {
  const secure = transport === 'ldaps'
  const oldScheme = secure ? /^ldap:\/\//i : /^ldaps:\/\//i
  if (!oldScheme.test(uri)) return uri
  const address = uri.replace(oldScheme, secure ? 'ldaps://' : 'ldap://')
  return secure ? address.replace(/:389(?=\/|$)/, ':636') : address.replace(/:636(?=\/|$)/, ':389')
}

export function createLdapConfig(category) {
  const prefix = category === 'ldap_ha' ? 'AUTH_LDAP_HA' : 'AUTH_LDAP'
  const key = (suffix) => prefix + '_' + suffix
  const tlsFiles = ['CACERT', 'CERT', 'KEY'].map((name) => [
    key(name + '_CONTENT'),
    key(name + '_SUMMARY')
  ])
  const tlsFields = tlsFiles.map(([field]) => field)
  const secretFields = [key('BIND_PASSWORD')]
  const numericFields = ['CONNECT_TIMEOUT', 'SEARCH_PAGED_SIZE', 'CACHE_TIMEOUT'].map(key)
  const serverFields = ['SERVER_URI', 'BIND_DN', 'BIND_PASSWORD', 'CONNECT_TIMEOUT'].map(key)
  const searchFields = ['SEARCH_OU', 'SEARCH_FILTER', 'USER_ATTR_MAP'].map(key)
  const sections = [
    { id: 'ldap-basic', title: 'SettingsForm.BasicSection', fields: [prefix] },
    { id: 'ldap-server', title: 'AuthSettings', fields: serverFields },
    {
      id: 'ldap-security',
      title: 'LdapSettings.Security',
      fields: [key('TRANSPORT'), ...tlsFields]
    },
    {
      id: 'ldap-search',
      title: 'LdapSettings.Search',
      fields: [...searchFields, key('SEARCH_PAGED_SIZE'), key('CACHE_TIMEOUT')]
    },
    {
      id: 'ldap-sync',
      title: 'LdapSettings.Sync',
      fields: ['ALWAYS_UPDATE_USER', 'STRICT_SYNC', 'EXPAND_NESTED_GROUPS'].map(key)
    }
  ]

  function hasTls(values) {
    return ['ldaps', 'starttls'].includes(values[key('TRANSPORT')])
  }

  function canExpandNestedGroups(values) {
    if (typeof values[key('EXPAND_NESTED_GROUPS')] !== 'boolean') return false
    try {
      const groups = JSON.parse(values[key('USER_ATTR_MAP')])?.groups
      return typeof groups === 'string' && groups.trim().toLowerCase() === 'memberof'
    } catch {
      // The JSON editor also emits unfinished drafts.
      return false
    }
  }

  // The API never returns saved secrets. A blank editor keeps the existing value.
  function readDraft(response) {
    const draft = { ...response }
    delete draft[key('BIND_PASSWORD_CONFIGURED')]
    draft[key('TRANSPORT')] = transportForUri(
      draft[key('SERVER_URI')],
      draft[key('START_TLS')] ? 'starttls' : 'none'
    )
    delete draft[key('START_TLS')]
    draft[key('BIND_PASSWORD')] = ''
    for (const [field, summary] of tlsFiles) {
      draft[field] = { content: '', filename: '', summary: draft[summary] || null }
      delete draft[summary]
    }
    const mapping = draft[key('USER_ATTR_MAP')]
    if (mapping != null && typeof mapping !== 'string') {
      draft[key('USER_ATTR_MAP')] = JSON.stringify(mapping, null, 2)
    }
    return draft
  }

  function toPayload(values, encodeContent = (content) => content) {
    const payload = { ...values }
    if (Object.hasOwn(payload, key('TRANSPORT'))) {
      payload[key('START_TLS')] = payload[key('TRANSPORT')] === 'starttls'
      delete payload[key('TRANSPORT')]
    }
    for (const field of tlsFields) {
      const content = payload[field]?.content
      if (content) payload[field] = encodeContent(content)
      else delete payload[field]
    }
    if (!payload[key('BIND_PASSWORD')]) delete payload[key('BIND_PASSWORD')]
    for (const field of numericFields) {
      if (Object.hasOwn(payload, field)) payload[field] = Number(payload[field])
    }
    if (Object.hasOwn(payload, key('USER_ATTR_MAP'))) {
      payload[key('USER_ATTR_MAP')] = JSON.parse(payload[key('USER_ATTR_MAP')])
    }
    return payload
  }

  // Test the visible connection and user search draft, never the saved-only sync settings.
  function connectionFields(values) {
    return [
      prefix,
      ...serverFields,
      key('TRANSPORT'),
      ...(hasTls(values) ? tlsFields : []),
      ...searchFields
    ]
  }

  return {
    category,
    prefix,
    key,
    sections,
    numericFields,
    secretFields,
    hasTls,
    canExpandNestedGroups,
    readDraft,
    toPayload,
    connectionFields
  }
}
