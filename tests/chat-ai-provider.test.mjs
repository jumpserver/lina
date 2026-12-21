import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { computed, nextTick, reactive, watch } from 'vue'

const source = await readFile(
  new URL('../src/views/settings/ChatAI/provider.js', import.meta.url),
  'utf8'
)
const load = new Function(
  'computed',
  'watch',
  'inject',
  'SETTINGS_EDITOR_CONTEXT',
  source.replace(/^import .*$/gm, '').replaceAll('export function', 'function') +
    '\nreturn { isValidURL, providerPayload, useProvider }'
)
const draft = reactive({
  CHAT_AI_BASE_URL: 'https://models.example/v1',
  CHAT_AI_API_TYPE: 'auto',
  CHAT_AI_IGNORE_VERIFY_CERTS: true,
  CHAT_AI_PROXY: 'http://proxy:3128',
  CHAT_AI_MODEL: 'model'
})
const { isValidURL, providerPayload, useProvider } = load(
  computed,
  watch,
  () => ({ getValues: () => draft, keyRevision: () => 0 }),
  Symbol()
)

test('model discovery and testing use the current protocol, TLS and proxy settings', async () => {
  const { onProviderChange } = useProvider()
  let resets = 0
  onProviderChange(() => resets++)
  assert.deepEqual(providerPayload(draft), { ...draft })
  draft.CHAT_AI_IGNORE_VERIFY_CERTS = false
  await nextTick()
  draft.CHAT_AI_API_TYPE = 'chat_completions'
  await nextTick()
  draft.CHAT_AI_PROXY = ''
  await nextTick()
  assert.equal(resets, 3)
  assert.deepEqual(providerPayload(draft), { ...draft })
})

test('proxy URLs allow a bare host and port while model URLs can include an endpoint path', () => {
  for (const url of ['', 'http://proxy:3128', 'https://[::1]:443/']) {
    assert.ok(isValidURL(url, 'proxy'), url)
  }
  for (const suffix of [':0', ':65536', ':', '/path', '?', '#fragment']) {
    assert.equal(isValidURL('https://proxy' + suffix, 'proxy'), false, suffix)
  }
  assert.equal(isValidURL('http://user@proxy', 'proxy'), false)
  assert.equal(isValidURL('socks5://proxy', 'proxy'), false)
  assert.ok(isValidURL('https://models.example/v1/chat/completions'))
  assert.equal(isValidURL('https://models.example/v1?key=x'), false)
  assert.ok(isValidURL('https://assistant.example/?lang=zh', 'iframe'))
})
