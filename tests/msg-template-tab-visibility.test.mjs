import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'

// Message templates are an Enterprise Edition capability, so the tab must stay
// hidden for community editions instead of rendering an empty page. The page
// keeps its own license/permission guard for direct mounts and license loss.
const stripModuleSyntax = (content) =>
  content
    .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*$/gm, '')
    .replace('export default', 'return')

async function componentOptions(file, dependencies) {
  const source = await readFile(new URL(file, import.meta.url), 'utf8')
  const { descriptor } = parse(source)
  return new Function(...Object.keys(dependencies), stripModuleSyntax(descriptor.script.content))(
    ...Object.values(dependencies)
  )
}

const settingsPage = await componentOptions('../src/views/settings/Msg/index.vue', {
  SettingsFieldHelp: {},
  TabPage: {},
  Email: {},
  MsgTemplate: {},
  Subscribe: {},
  SMS: {},
  Announcement: {},
  Webhook: {}
})

const templatePage = await componentOptions('../src/views/settings/Msg/MsgTemplate/index.vue', {
  markRaw: (value) => value,
  SettingsCatalog: {},
  SettingsCatalogCard: {},
  SettingsFormDialog: {},
  SettingsFormPanel: {},
  SettingsInput: {},
  inputModality: {},
  TemplateEditorDrawer: {},
  textField: () => ({}),
  USER_CREATED_TEMPLATE: 'users/_msg_user_created.html',
  templateGroup: () => 'User',
  templateDescriptionKey: () => 'NotificationTemplates.EventHelp',
  errorText: (error, fallback) => error?.message || fallback
})

function hiddenTabs({ licensed, permissions = [] }) {
  const vm = {
    $t: (key) => key,
    $hasPerm: (permission) => permissions.includes(permission),
    $store: { getters: { hasValidLicense: licensed } }
  }
  Object.assign(vm, settingsPage.methods)
  Object.assign(vm, settingsPage.data.call(vm))
  return Object.fromEntries(vm.submenu.map((entry) => [entry.name, entry.hidden]))
}

function createTemplatePage({ licensed, superAdmin = true, permitted = true, templates = [] }) {
  const requests = []
  const vm = {
    $t: (key) => key,
    $hasPerm: () => permitted,
    $store: {
      getters: { hasValidLicense: licensed, currentUserIsSuperAdmin: superAdmin }
    },
    $axios: {
      get: async (url, config) => {
        requests.push({ url, config })
        return templates
      }
    }
  }
  Object.assign(vm, templatePage.methods)
  Object.assign(vm, templatePage.data.call(vm))
  for (const [name, getter] of Object.entries(templatePage.computed)) {
    Object.defineProperty(vm, name, { get: () => getter.call(vm) })
  }
  return { vm, requests }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

test('community edition hides the message template tab that used to render blank', () => {
  const tabs = hiddenTabs({
    licensed: false,
    permissions: ['settings.change_email']
  })
  assert.equal(tabs.MsgTemplate, true)
  // The community edition still exposes the email and subscription tabs.
  assert.equal(tabs.Email, false)
})

test('a valid license and the email permission keep the tab available', () => {
  const tabs = hiddenTabs({
    licensed: true,
    permissions: ['settings.change_email']
  })
  assert.equal(tabs.MsgTemplate, false)
})

test('the email permission still gates the tab for licensed users', () => {
  const tabs = hiddenTabs({ licensed: true })
  assert.equal(tabs.MsgTemplate, true)
})

test('the webhook tab follows the view permission returned by Core', () => {
  const permissions = ['notifications.view_webhook']
  assert.equal(hiddenTabs({ licensed: true, permissions }).Webhook, false)
  assert.equal(hiddenTabs({ licensed: false, permissions }).Webhook, false)
  assert.equal(hiddenTabs({ licensed: true }).Webhook, true)
})

test('cleanup shows webhook retention only when Core provides the field', async () => {
  const cleanup = await componentOptions('../src/views/settings/Task/Clean.vue', {
    SettingsForm: {},
    createSettingsNumberField: (options) => options
  })
  const key = 'WEBHOOK_DELIVERY_KEEP_DAYS'
  for (const available of [false, true]) {
    const form = { $t: (key) => key, ...cleanup.methods }
    Object.assign(form, cleanup.data.call(form))
    Object.defineProperty(form, 'numericFields', { get: cleanup.computed.numericFields })
    const meta = available ? { [key]: { min_value: 7 } } : {}
    form.setRetentionLimits(meta)
    assert.equal(
      form.fields.some(([title]) => title === 'CleanupSettings.Notifications'),
      available
    )
    assert.equal(Object.hasOwn(form.fieldsMeta, key), available)
    assert.equal(form.numericFields.includes(key), available)
    assert.ok(form.numericFields.includes('LOGIN_LOG_KEEP_DAYS'))
    if (available) {
      assert.equal(form.fieldsMeta[key].min, 7)
      assert.equal(form.normalizeDays({ [key]: '30' })[key], 30)
    }
  }
})

test('community edition mounts the page without requesting templates', async () => {
  const { vm, requests } = createTemplatePage({ licensed: false })
  templatePage.mounted.call(vm)
  await flush()
  assert.equal(requests.length, 0)
  assert.equal(vm.loading, false)
  assert.equal(vm.loaded, false)
})

test('licensed super admins load templates when the page mounts', async () => {
  const { vm, requests } = createTemplatePage({
    licensed: true,
    templates: [{ template_name: 'users/_msg_user_created.html', label: 'User created' }]
  })
  templatePage.mounted.call(vm)
  await flush()
  assert.equal(requests.length, 1)
  assert.equal(requests[0].url, '/api/v1/notifications/templates/')
  assert.equal(requests[0].config.disableFlashErrorMsg, true)
  assert.equal(vm.loaded, true)

  // Re-activation reuses the loaded catalogue instead of fetching it again.
  templatePage.activated.call(vm)
  await flush()
  assert.equal(requests.length, 1)
})

test('licensed users without super admin rights cannot load templates', async () => {
  const { vm, requests } = createTemplatePage({ licensed: true, superAdmin: false })
  templatePage.mounted.call(vm)
  await flush()
  assert.equal(requests.length, 0)
})

test('licensed users without the email permission cannot load templates', async () => {
  const { vm, requests } = createTemplatePage({ licensed: true, permitted: false })
  templatePage.mounted.call(vm)
  await flush()
  assert.equal(requests.length, 0)
})

test('losing the license clears the loaded catalogue without new requests', async () => {
  const { vm, requests } = createTemplatePage({
    licensed: true,
    templates: [{ template_name: 'users/_msg_user_created.html', label: 'User created' }]
  })
  templatePage.mounted.call(vm)
  await flush()
  assert.equal(vm.templates.length, 1)

  templatePage.watch.canManage.call(vm, false)
  assert.equal(vm.templates.length, 0)
  assert.equal(vm.loaded, false)
  assert.equal(requests.length, 1)
})
