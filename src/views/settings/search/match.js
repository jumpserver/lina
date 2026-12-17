function normalize(text) {
  return text.trim().replace(/\s+/g, ' ').toLowerCase()
}

// Mixed-language labels such as "LDAP认证" are often typed without spaces.
// Use the same boundaries when highlighting the original label.
export function searchTerms(query) {
  const spaced = query.replace(/\p{Script=Han}(?=[a-z\d])|[a-z\d](?=\p{Script=Han})/giu, '$& ')
  return [...new Set(spaced.trim().split(/\s+/))]
}

// Show one short passage for all matching words. When two matches are far
// apart, omit the intervening text rather than printing the entire help.
function excerpt(description, terms) {
  // Prefer the single matching summary or detail, even if the API and the
  // visible help describe the same behavior with slightly different wording.
  const paragraphs = description.split('\n')
  const text =
    paragraphs.find((part) => terms.every((term) => normalize(part).includes(term))) ||
    paragraphs.join(' · ')
  if (text.length <= 90) return text
  const lower = text.toLowerCase()
  const first = Math.min(...terms.map((term) => lower.indexOf(term)))
  const last = Math.max(...terms.map((term) => lower.indexOf(term) + term.length))
  const start = Math.max(0, first - 24)
  const end = Math.min(text.length, last + 32)
  const body =
    end - start > 90
      ? text.slice(start, start + 44) + '…' + text.slice(end - 44, end)
      : text.slice(start, end)
  return (start ? '…' : '') + body + (end < text.length ? '…' : '')
}

function matchEntry(entry, phrase, terms) {
  const { service } = entry
  const methodTarget = service && (entry.type === 'tab' || entry.variable === service.authKey)
  const title = normalize(entry.title)
  const parents = entry.path.at(-1) === entry.title ? entry.path.slice(0, -1) : entry.path
  const pathParts = parents.map(normalize)
  const serviceName = service && !methodTarget ? normalize(service.name) : ''
  const aliases = [...(entry.aliases || []), entry.variable].filter(Boolean)
  if (methodTarget) aliases.push(...service.aliases)
  const description = entry.description || ''
  const help = normalize(description)
  const reasons = new Set()
  const helpTerms = []
  let rank = Infinity
  let titleHits = 0
  let variableHit = false

  for (const term of terms) {
    if (title.includes(term)) {
      titleHits++
      rank = Math.min(rank, title === phrase ? 0 : title.startsWith(term) ? 1 : 2)
      continue
    }
    const inPath = pathParts.some((part) => part.includes(term))
    // A localized service tab can also be addressed by its original name.
    if (!inPath && serviceName === term) {
      reasons.add(service.name)
      continue
    }
    // A full path segment or a qualifier only narrows the search. Don't
    // count its repetition in every field's variable prefix or help.
    if (entry.type === 'field' && inPath && (terms.length > 1 || pathParts.includes(term))) continue
    const needsReason = !inPath || entry.type === 'field'
    const alias = aliases.find((text) => normalize(text).includes(term))
    if (alias) {
      if (alias === entry.variable || entry.variableAliases?.includes(alias)) variableHit = true
      rank = Math.min(rank, 3)
      if (needsReason && !entry.condition?.includes(alias)) reasons.add(alias)
    } else if (help.includes(term)) {
      rank = Math.min(rank, 4)
      if (needsReason) helpTerms.push(term)
    } else if (!inPath) {
      return null
    }
  }
  // Ancestors can narrow a query but must not return all of their descendants.
  if (rank === Infinity) return null
  // A method name repeated in its own help or variable prefix adds no detail.
  // Keep explicit field names, more specific queries and hits in other menus.
  if (service && !methodTarget && (!titleHits || entry.type === 'section')) {
    const names = normalize(service.title + ' ' + service.name)
    const labels = normalize(service.aliases.join(' '))
    if (
      terms.some((term) => names.includes(term)) &&
      terms.every((term) => labels.includes(term))
    ) {
      return null
    }
  }
  if (helpTerms.length) reasons.add(excerpt(description, helpTerms))
  // Labels and setting keys identify a field directly. A match only in help
  // or a display alias needs the full breadcrumb to explain its context.
  const path = parents.slice(1)
  const usePath =
    (entry.type === 'field' && !titleHits && !variableHit) ||
    entry.type === 'tab' ||
    entry.type === 'section' ||
    (entry.type === 'card' && service?.enabled !== false)
  const exactVariable =
    normalize(entry.variable || '') === phrase ||
    !!entry.variableAliases?.some((name) => normalize(name) === phrase)
  return {
    entry,
    title: usePath ? [...path, entry.title].join(' › ') : entry.title,
    path: usePath ? '' : path.join(' › '),
    reason: [...reasons].join(' · '),
    rank,
    titleHits,
    methodKey: methodTarget ? entry.route + ':' + service.authKey : '',
    exact: rank === 0 || exactVariable,
    exactVariable,
    directMethod: !!methodTarget && rank < 4,
    directField: !methodTarget && entry.type === 'field' && rank < 4,
    menuHit: normalize(entry.menu?.title || '').includes(phrase)
  }
}

function sectionKey(entry) {
  const section = entry.type === 'section' ? entry.title : entry.section
  return [entry.route, entry.tab, section].join(':')
}

export function matchSettings(entries, query) {
  const phrase = normalize(query)
  if (!phrase) return []
  const terms = searchTerms(phrase)
  const matches = new Map()
  // The card, tab and enable switch are three ways into one integration.
  // Merge only matching destinations so explicit catalog queries still work.
  const priority = { field: 3, tab: 2, card: 1 }
  for (const entry of entries) {
    const match = matchEntry(entry, phrase, terms)
    if (!match) continue
    const key = match.methodKey || entry.id
    const previous = matches.get(key)
    if (previous && (!match.methodKey || priority[previous.entry.type] >= priority[entry.type])) {
      continue
    }
    matches.set(key, match)
  }
  const coveredSections = new Set()
  for (const { entry } of matches.values()) {
    if (entry.type !== 'section' && entry.section) coveredSections.add(sectionKey(entry))
  }
  // The matching child already shows its section. Keep exact section searches
  // and sections with no matching children as direct navigation targets.
  return [...matches.values()]
    .filter(
      ({ entry, exact }) =>
        entry.type !== 'section' || exact || !coveredSections.has(sectionKey(entry))
    )
    .sort(
      (a, b) =>
        b.exactVariable - a.exactVariable ||
        b.exact - a.exact ||
        b.directMethod - a.directMethod ||
        b.directField - a.directField ||
        a.rank - b.rank ||
        b.titleHits - a.titleHits ||
        b.menuHit - a.menuHit
    )
}
