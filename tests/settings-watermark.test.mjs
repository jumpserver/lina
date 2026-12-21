import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { compileFunction } from 'node:vm'
import { parse } from '@vue/compiler-sfc'
import { createRenderer, markRaw, nextTick } from 'vue'
import { createStore, mapGetters, mapState } from 'vuex'
import { register } from 'node:module'

register('./theme-alias-hook.mjs', import.meta.url)

const { adaptWatermarkColor, WATERMARK_GLOBAL_ALPHA } =
  await import('../src/utils/theme/watermark.js')

async function load(path, dependencies) {
  const source = await readFile(new URL(`../src/${path}`, import.meta.url), 'utf8')
  const script = path.endsWith('.vue') ? parse(source).descriptor.script.content : source
  return compileFunction(
    script
      .replace(/^import[\s\S]*?from ['"][^'"]+['"]\s*$/gm, '')
      .replace('export default', 'return'),
    Object.keys(dependencies),
    { filename: path }
  )(...Object.values(dependencies))
}

test('saved console watermark settings update one live watermark without a reload', async () => {
  const settings = await load('store/modules/settings.js', {
    defaultSettings: {},
    getStoredThemeMode: () => 'light'
  })
  const store = createStore({
    modules: { settings },
    getters: {
      hasValidLicense: () => true,
      currentUser: () => ({ username: 'alex' }),
      publicSettings: (state) => state.settings.publicSettings,
      resolvedTheme: (state) => state.settings.resolvedTheme
    }
  })
  const session = await load('views/settings/Security/Session.vue', {
    SettingsForm: {},
    SettingsTextEditor: {},
    SettingsColorPicker: {},
    createSettingsDurationField() {},
    createSettingsNumberField() {}
  })
  const { config } = session.data.call({ $store: store, $t: String, $tm: String })
  const strategy = await load('components/Settings/saveStrategy.js', {})
  const color = 'SECURITY_WATERMARK_COLOR'
  const trigger = strategy.methods.autoSaveTrigger.call(
    { ...config, totalFields: [{ id: color, type: 'input' }] },
    color
  )
  assert.equal(trigger, 'change', 'confirming a color must save without a second click')
  const renders = []
  class Watermark {
    constructor(options) {
      this.options = options
    }
    create() {
      renders.push(this.options)
    }
    changeOptions(options) {
      renders.push(options)
    }
    destroy() {
      renders.push(null)
    }
  }
  const App = await load('App.vue', {
    Watermark,
    markRaw,
    mapGetters,
    mapState,
    WebScreenLock: {},
    adaptWatermarkColor,
    WATERMARK_GLOBAL_ALPHA,
    webSessionLockState: {}
  })
  const renderer = createRenderer({ createComment: () => ({}), insert() {}, remove() {} })
  const app = renderer.createApp({ ...App, mounted() {}, render: () => null })
  app.config.globalProperties.$moment = () => ({ format: () => '' })
  const vm = app.use(store).mount({})
  const save = async (changes, response = {}) => {
    config.afterSave(response, changes)
    await nextTick()
  }

  store.commit('settings/SET_PUBLIC_SETTINGS', {
    SECURITY_WATERMARK_ENABLED: true,
    SECURITY_WATERMARK_CONSOLE_CONTENT: 'old',
    SECURITY_WATERMARK_FONT_SIZE: 12,
    SECURITY_WATERMARK_ROTATE: 45
  })
  await nextTick()
  const first = vm.watermark
  assert.equal(renders[0].content, 'old')
  await save(
    {
      SECURITY_WATERMARK_CONSOLE_CONTENT: ' draft ',
      SECURITY_WATERMARK_FONT_SIZE: 24,
      [color]: '#abc'
    },
    { SECURITY_WATERMARK_CONSOLE_CONTENT: 'Hello ${userName}', SECURITY_WATERMARK_ENABLED: false }
  )
  assert.equal(vm.watermark, first)
  assert.equal(renders.length, 2)
  assert.equal(renders[1].content, 'Hello alex')
  assert.equal(renders[1].fontSize, '24px')
  assert.equal(renders[1].lineHeight, 24)
  assert.equal(renders[1].fontColor, '#abc')
  assert.equal(renders[1].rotate, 45)

  await save({ SECURITY_WATERMARK_SESSION_CONTENT: 'asset', SECURITY_MAX_IDLE_TIME: 90 })
  assert.equal(renders.length, 2)
  assert.equal(store.getters.publicSettings.SECURITY_MAX_IDLE_TIME, undefined)
  await save({ SECURITY_WATERMARK_ENABLED: false })
  assert.equal(renders.at(-1), null)
  await save({ SECURITY_WATERMARK_ROTATE: 0 })
  assert.equal(renders.length, 3)
  await save({ SECURITY_WATERMARK_ENABLED: true })
  assert.equal(renders.at(-1).rotate, 0)
  assert.equal(renders.at(-1).content, 'Hello alex')

  // Switching to dark mode repaints the live watermark with a softened colour.
  const lightRenders = renders.length
  store.commit('settings/SET_THEME_MODE', { mode: 'dark', resolved: 'dark' })
  await nextTick()
  assert.equal(renders.length, lightRenders + 1)
  assert.equal(renders.at(-1).fontColor, adaptWatermarkColor('#abc', 'dark'))
  assert.notEqual(renders.at(-1).fontColor, '#abc')
  assert.equal(renders.at(-1).globalAlpha, WATERMARK_GLOBAL_ALPHA)
  app.unmount()
})
