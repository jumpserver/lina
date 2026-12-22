// Teaches Node the two bundler conventions the theme helpers rely on: the `@/`
// alias from vite.config.js and extensionless imports. Also lets JSON be
// imported without attributes, which vite allows by default.
import { access, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const srcRoot = new URL('../src/', import.meta.url)
const KNOWN_EXTENSION = /\.(js|mjs|json|vue|scss|css)$/

async function firstExisting(candidates) {
  for (const candidate of candidates) {
    try {
      await access(fileURLToPath(candidate))
      return candidate
    } catch (e) {
      // Try the next candidate.
    }
  }
  return null
}

export async function resolve(specifier, context, nextResolve) {
  if (KNOWN_EXTENSION.test(specifier) || !/^(\.|@\/)/.test(specifier)) {
    return nextResolve(specifier, context)
  }

  const candidates = []
  if (specifier.startsWith('@/')) {
    const target = specifier.slice(2)
    candidates.push(new URL(`${target}.js`, srcRoot), new URL(`${target}/index.js`, srcRoot))
  } else if (context.parentURL) {
    const parent = new URL(context.parentURL)
    candidates.push(new URL(`${specifier}.js`, parent), new URL(`${specifier}/index.js`, parent))
  }

  const found = await firstExisting(candidates)
  return nextResolve(found ? found.href : specifier, context)
}

export async function load(url, context, nextLoad) {
  if (url.endsWith('.json')) {
    const source = await readFile(fileURLToPath(url), 'utf8')
    return { format: 'module', shortCircuit: true, source: `export default ${source}` }
  }
  return nextLoad(url, context)
}
