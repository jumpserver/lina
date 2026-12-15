import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

const source = (await readFile(new URL('../src/utils/jumpwaf.js', import.meta.url), 'utf8'))
  .replace(/^import .*$/gm, '')
  .replace('export async function', 'return async function')

function entry({ protocol = 'https:', popup = true, result = { ticket: 'a'.repeat(64) } } = {}) {
  const calls = []
  const submissions = []
  const errors = []
  const doc = {
    body: { appendChild() {} },
    createElement() {
      return {
        appendChild(input) { this.input = input },
        submit() { submissions.push(this) },
        remove() {}
      }
    }
  }
  const tab = { document: doc, opener: true, close() { this.closed = true } }
  const window = {
    location: { origin: 'https://console.example:9443', protocol },
    open: () => popup ? tab : null
  }
  const request = async (params) => {
    calls.push(params)
    if (result instanceof Error) throw result
    return result
  }
  const open = new Function('window', 'document', 'request', 'message', 'i18n', source)(
    window, doc, request, { error: (error) => errors.push(error) }, { t: (key) => key }
  )
  return { calls, submissions, tab, open, errors }
}

test('exchange a one-time ticket in a same-origin form without a URL token', async () => {
  for (const popup of [true, false]) {
    const { open, calls, tab, submissions } = entry({ popup })
    assert.equal(await open(true), true)
    if (popup) assert.equal(tab.opener, null)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, '/api/v1/common/jumpwaf/sso/')
    assert.equal(calls[0].method, 'post')
    assert.equal(submissions.length, 1)
    const form = submissions[0]
    assert.equal(form.action, 'https://console.example:9443/jumpwaf/sso/exchange')
    assert.equal(form.method, 'post')
    assert.equal(form.input.name, 'ticket')
    assert.equal(form.input.type, 'hidden')
    assert.equal(form.input.value, 'a'.repeat(64))
  }
})

test('no ticket over HTTP or after cancellation, bad replies and denied requests', async () => {
  const http = entry({ protocol: 'http:' })
  assert.equal(await http.open(false), false)
  assert.equal(http.calls.length, 0)
  const cancelled = entry()
  cancelled.tab.closed = true
  assert.equal(await cancelled.open(true), false)
  assert.equal(cancelled.submissions.length, 0)
  for (const result of [{ ticket: 'invalid' }, Object.assign(new Error(), { response: { status: 403 } })]) {
    const { open, tab, submissions, errors } = entry({ result })
    assert.equal(await open(true), false)
    assert.equal(tab.closed, true)
    assert.equal(submissions.length, 0)
    assert.equal(errors.length, 1)
  }
})
