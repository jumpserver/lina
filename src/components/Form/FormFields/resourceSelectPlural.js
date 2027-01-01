const RESOURCE_PLURAL_PAIRS = [
  { singularKey: 'User', pluralKey: 'Users' },
  { singularKey: 'UserGroup', pluralKey: 'UserGroups' },
  { singularKey: 'Asset', pluralKey: 'Assets' },
  { singularKey: 'Node', pluralKey: 'Nodes' },
  { singularKey: 'Label', pluralKey: 'Labels' },
  { singularKey: 'Application', pluralKey: 'Applications' },
  { singularKey: 'CommandGroup', pluralChoice: 2 },
  { singularKey: 'Component', pluralChoice: 2 }
]

function isSingularCount(locale, count) {
  return locale === 'fr' ? count <= 1 : count === 1
}

export function resolveResourceNameForCount(t, tc, locale, resourceName, count) {
  if (!resourceName) return ''
  const useSingular = isSingularCount(locale, count)
  for (const pair of RESOURCE_PLURAL_PAIRS) {
    const singular = t(pair.singularKey)
    const plural = pair.pluralKey
      ? t(pair.pluralKey)
      : typeof tc === 'function'
        ? tc(pair.singularKey, pair.pluralChoice)
        : singular
    if (resourceName === singular || resourceName === plural) {
      return useSingular ? singular : plural
    }
  }
  if (locale === 'en') {
    if (resourceName === t('AssetPermission')) {
      return useSingular ? 'Authorization' : resourceName
    }
    if (resourceName === t('RecipientServer')) {
      return useSingular ? resourceName : `${resourceName}s`
    }
  }
  return resourceName
}

export function formatResourceSelectedCount(t, tc, locale, count, resourceName) {
  if (!resourceName) {
    return t('BatchProcessing', { number: count }, count)
  }
  const resource = resolveResourceNameForCount(t, tc, locale, resourceName, count)
  return t('ResourceSelectSelectedCount', { count, resource }, count)
}
