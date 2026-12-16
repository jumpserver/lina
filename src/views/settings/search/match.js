function normalize(text) {
  return text.trim().replace(/\s+/g, ' ').toLowerCase()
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
  const title = normalize(entry.title)
  const parents = entry.path.at(-1) === entry.title ? entry.path.slice(0, -1) : entry.path
  const parent = normalize(parents.join(' › '))
  const aliases = [...(entry.aliases || []), entry.variable].filter(Boolean)
  const description = entry.description || ''
  const help = normalize(description)
  const hint = normalize(entry.hint || '')
  const reasons = new Set(entry.hint ? [entry.hint] : [])
  const helpTerms = []
  let rank = Infinity
  let titleHits = 0

  for (const term of terms) {
    if (title.includes(term)) {
      titleHits++
      rank = Math.min(rank, title === phrase ? 0 : title.startsWith(term) ? 1 : 2)
      continue
    }
    const inPath = parent.includes(term)
    const needsReason = !inPath && !hint.includes(term)
    const alias = aliases.find((text) => normalize(text).includes(term))
    if (alias) {
      rank = Math.min(rank, 3)
      if (needsReason) reasons.add(alias)
    } else if (hint.includes(term) || help.includes(term)) {
      rank = Math.min(rank, 4)
      if (needsReason) helpTerms.push(term)
    } else if (!inPath) {
      return null
    }
  }
  // Ancestors can narrow a query but must not return all of their descendants.
  if (rank === Infinity) return null
  if (helpTerms.length) reasons.add(excerpt(description, helpTerms))
  // Keep the Settings root searchable, but start the breadcrumb at the sidebar menu.
  const path = parents.slice(1).join(' › ')
  return { entry, path, rank, titleHits, reason: [...reasons].join(' · ') }
}

export function matchSettings(entries, query) {
  const phrase = normalize(query)
  if (!phrase) return []
  const terms = [...new Set(phrase.split(' '))]
  const matches = new Map()
  for (const entry of entries) {
    if (matches.has(entry.id)) continue
    const match = matchEntry(entry, phrase, terms)
    if (match) matches.set(entry.id, match)
  }
  // Stable sort preserves menu, tab and field order within each tier.
  return [...matches.values()].sort((a, b) => a.rank - b.rank || b.titleHits - a.titleHits)
}
