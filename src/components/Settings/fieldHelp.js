const wideCharacter =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303f\uff00-\uffef]/u

export function fieldHelpWeight(text) {
  return Array.from(text).reduce(
    (weight, character) => weight + (wideCharacter.test(character) ? 2 : 1),
    0
  )
}

function firstSentence(text) {
  for (const match of text.matchAll(/[。！？!?；;\n]|\.(?=\s|$)/gu)) {
    if (match[0] === '.') {
      const word = text.slice(0, match.index + 1).match(/[a-z.]+$/i)?.[0]
      if (/^(?:e\.g|i\.e|mr|mrs|ms|dr|prof|vs)\.$/i.test(word || '')) continue
    }
    return text.slice(0, match.index + match[0].length).trim()
  }
  return text
}

function shortenAtBoundary(text, limit) {
  const characters = Array.from(text)
  let weight = 0
  let boundary = 0
  for (let index = 0; index < characters.length; index++) {
    const character = characters[index]
    const next = characters[index + 1] || ''
    weight += wideCharacter.test(character) ? 2 : 1
    const canBreak =
      !next ||
      /\s/u.test(character) ||
      /\s/u.test(next) ||
      wideCharacter.test(character) ||
      wideCharacter.test(next)
    if (weight <= limit) {
      if (canBreak) boundary = index + 1
      continue
    }
    if (boundary || canBreak) {
      // A single long word/address is kept whole rather than cut into a
      // misleading fragment. CJK can wrap at character boundaries.
      const end = boundary || index + 1
      const summary = characters.slice(0, end).join('').trimEnd()
      return end < characters.length ? `${summary}…` : summary
    }
  }
  return text
}

export function summarizeFieldHelp(text, limit = 140) {
  const normalized = text.trim()
  if (!normalized) return ''
  const sentence = firstSentence(normalized)
  if (fieldHelpWeight(sentence) <= limit) return sentence
  const clauseEnd = sentence.search(/[，]|,(?=\s|$)/u)
  if (clauseEnd !== -1) {
    const clause = sentence.slice(0, clauseEnd + 1).trim()
    if (fieldHelpWeight(clause) <= limit) return clause
  }
  return shortenAtBoundary(sentence, limit)
}
