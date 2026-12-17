import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import MarkdownIt from 'markdown-it'
import { createI18n } from 'vue-i18n'

const source = await readFile(
  new URL(
    '../src/views/accounts/Integration/AccountRotationDetail/CredentialPolicyDocumentation.vue',
    import.meta.url
  ),
  'utf8'
)
const { descriptor } = parse(source)
const policy = new Function(
  'IBox',
  'MarkdownRenderer',
  'subscribedAccountLabel',
  descriptor.script.content.replace(/^import .*$/gm, '').replace('export default', 'return')
)(null, null, null)

for (const locale of ['en', 'zh', 'zh_hant']) {
  test(`rotation policy renders its waiting table and emphasis in ${locale}`, async () => {
    const messages = JSON.parse(
      await readFile(new URL(`../src/i18n/langs/${locale}.json`, import.meta.url))
    )
    const { t, tm } = createI18n({ legacy: false, locale, messages: { [locale]: messages } }).global
    const sections = policy.computed.documentationSections.call({ $t: t, $tm: tm, object: {} })
    const markdown = new MarkdownIt()
    const html = Object.fromEntries(
      sections.map(({ id, content }) => [id, markdown.render(content)])
    )
    assert.match(html.blockers, /<table>/)
    assert.match(html.blockers, /<td>.+?<\/td>/)
    for (const section of [html.requirements, html.events]) {
      assert.match(section, /<strong>/)
      assert.doesNotMatch(section, /\*\*/)
    }
  })
}
