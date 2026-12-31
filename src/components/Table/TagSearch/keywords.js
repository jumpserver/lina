export function unquoteValue(text) {
  return /^".*"$/.test(text) ? text.slice(1, -1).replace(/\\(["\\])/g, '$1') : text
}

// A standalone quoted keyword bypasses the expression grammar. Quotes inside a
// field (e.g. name:"A OR B") still belong to that field's value.
export function quotedKeyword(text) {
  if (typeof text === 'string' && /^"(?:[^"\\]|\\.)*"$/u.test(text)) return unquoteValue(text)
}

// Commas separate successive keyword submissions except inside a quoted batch.
export function keywordBatches(text) {
  return String(text).match(/"(?:[^"\\]|\\.)*"(?=,|$)|[^,]+/gu) || []
}

// Each request value adds an AND group. Within a group a pipe separates
// alternatives. The words of an alternative may match different columns.
export function keywordGroups(query) {
  const groups = []
  const words = (text) => text.trim().split(/\s+/u).filter(Boolean)
  const batches = (key) =>
    [query[key]]
      .flat()
      .filter((value) => value != null)
      .map((value) => String(value).replaceAll('\0', '').toLowerCase())
  function add(alternatives) {
    const valid = alternatives.filter((terms) => terms.length)
    if (valid.length) groups.push(valid)
  }
  for (const value of batches('search')) {
    for (const batch of keywordBatches(value)) {
      const phrase = quotedKeyword(batch)
      if (phrase == null) add(batch.split('|').map(words))
      else if (phrase.trim()) add([[phrase]])
    }
  }
  for (const value of batches('search__icontains_any')) add(value.split(',').map(words))
  for (const value of batches('search__icontains_all')) add([words(value.replaceAll(',', ' '))])
  return groups
}
