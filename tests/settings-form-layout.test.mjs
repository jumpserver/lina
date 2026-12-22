import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import { compile } from '@vue/compiler-dom'
import { renderToString } from '@vue/server-renderer'
import * as Vue from 'vue'
const contextSource = await readFile(
  new URL('../src/components/Settings/context.js', import.meta.url),
  'utf8'
)
const { SETTINGS_FORM_LAYOUT_DEFAULT, SETTINGS_FORM_PANEL } = await import(
  `data:text/javascript;base64,${Buffer.from(contextSource).toString('base64')}`
)

async function loadComponent(name, dependencies) {
  const source = await readFile(
    new URL(`../src/components/Settings/${name}.vue`, import.meta.url),
    'utf8'
  )
  const { descriptor } = parse(source)
  const component = new Function(
    ...Object.keys(dependencies),
    descriptor.script.content.replace(/^import .*$/gm, '').replace('export default', 'return')
  )(...Object.values(dependencies))
  component.render = new Function(
    'Vue',
    compile(descriptor.template.content, { mode: 'function', prefixIdentifiers: true }).code
  )(Vue)
  return component
}

const SettingsFormPanel = await loadComponent('SettingsFormPanel', { SETTINGS_FORM_PANEL })

async function renderForm({ inherited, layout, panel = false, sectionLayout } = {}) {
  const observed = []
  const model = { address: 'https://example.com' }
  const metadata = { address: { required: true } }
  const SettingsDataForm = Vue.defineComponent({
    props: ['standardLayout', 'form', 'fieldsMeta'],
    setup(props) {
      observed.push(props)
      return () => Vue.h('div', { 'data-standard': String(props.standardLayout) })
    }
  })
  const GenericCreateUpdateForm = {
    data: () => ({
      loading: false,
      fieldsMeta: metadata,
      form: model,
      canSubmit: true,
      isSubmitting: false,
      method: 'patch',
      iUrl: '/api/v1/settings/setting/?category=basic'
    }),
    methods: { handleAfterRemoteMeta() {} }
  }
  const SettingsForm = await loadComponent('SettingsForm', {
    GenericCreateUpdateForm,
    SettingsDataForm,
    SettingsFormPanel,
    SETTINGS_FORM_LAYOUT_DEFAULT,
    SETTINGS_FORM_PANEL
  })
  const body = () => Vue.h(SettingsForm, layout ? { layout } : {})
  const Section = {
    provide: () => (sectionLayout ? { [SETTINGS_FORM_LAYOUT_DEFAULT]: sectionLayout } : {}),
    render: () => (panel ? Vue.h(SettingsFormPanel, {}, { default: body }) : body())
  }
  const app = Vue.createSSRApp({ render: () => Vue.h(Section) })
  const warnings = []
  app.config.warnHandler = (message) => warnings.push(message)
  if (inherited) app.provide(SETTINGS_FORM_LAYOUT_DEFAULT, inherited)
  const html = await renderToString(app)
  assert.deepEqual(warnings, [], 'standard and custom presentations must render without warnings')
  assert.equal(observed.length, 1, 'presentation must keep one underlying form')
  assert.equal(Vue.toRaw(observed[0].form), model, 'presentation must preserve the existing draft')
  assert.equal(
    Vue.toRaw(observed[0].fieldsMeta),
    metadata,
    'presentation must preserve validation metadata'
  )
  return { html, standard: observed[0].standardLayout }
}

test('system settings use one full-width panel with centered content by default', async () => {
  const { html, standard } = await renderForm({ inherited: 'standard' })
  assert.equal(standard, true)
  assert.equal((html.match(/class="settings-form-panel(?: |")/g) || []).length, 1)
  assert.doesNotMatch(html, /settings-form-panel--constrained/)
  assert.doesNotMatch(html, /settings-form-panel--start/)
  assert.match(html, /--settings-form-panel-max-width:1000px/)
  assert.match(html, /--settings-control-width:580px/)
})

test('an existing panel is reused without nesting another surface', async () => {
  const { html, standard } = await renderForm({ inherited: 'standard', panel: true })
  assert.equal(standard, true)
  assert.equal((html.match(/class="settings-form-panel"/g) || []).length, 1)
})

test('dedicated forms and custom sections override the system default', async () => {
  for (const options of [{ layout: 'custom' }, { sectionLayout: 'custom' }]) {
    const { html, standard } = await renderForm({ inherited: 'standard', ...options })
    assert.equal(standard, false)
    assert.doesNotMatch(html, /class="settings-form-panel"/)
  }
})

test('forms outside system settings keep their layout unless explicitly opted in', async () => {
  const original = await renderForm()
  assert.equal(original.standard, false)
  assert.doesNotMatch(original.html, /class="settings-form-panel"/)
  const optedIn = await renderForm({ layout: 'standard' })
  assert.equal(optedIn.standard, true)
  assert.match(optedIn.html, /class="settings-form-panel(?: |")/)
})
