<template>
  <Page>
    <SettingsForm
      layout="custom"
      v-if="settings"
      url="/api/v1/xpack/interface/setting/"
      :object="settings"
      :fields="fields"
      :fields-meta="fieldsMeta"
      :dividers="['login_image']"
      :column-count="2"
      :can-submit="$hasPerm('settings.change_interface')"
      :has-detail-in-msg="false"
      :after-get-remote-meta="setOptions"
      :perform-submit="updateInterface"
      :after-save="syncAppearance"
    >
      <template v-if="isDev" #[`$id:theme`]>
        <ThemePreview />
      </template>
    </SettingsForm>
    <el-result v-else-if="failed" icon="error" :title="$t('LoadFailed')">
      <template #extra>
        <el-button @click="load">{{ $t('Retry') }}</el-button>
      </template>
    </el-result>
  </Page>
</template>

<script>
import { h } from 'vue'
import { getInterfaceInfo, previewThemes, updateInterface } from '@/api/interface'
import {
  SettingsForm,
  SettingsImageInput,
  SettingsInput,
  SettingsSelect,
  SettingsTextEditor
} from '@/components/Settings'
import { getI18nLocale } from '@/i18n/utils'
import { Page } from '@/layout/components'
import { IS_DEV } from '@/utils/env'
import RestoreAppearance from './Interface/RestoreAppearance.vue'
import ThemePreview from './Interface/ThemePreview.vue'

export default {
  name: 'InterfaceSettings',
  components: { Page, SettingsForm, ThemePreview },
  data() {
    const text = (key) => this.$t(`AppearanceSettings.${key}`)
    const field = (key, component, el = {}) => ({
      label: text(key),
      helpText: text(`${key}Help`),
      helpTextAsTip: false,
      helpTextAsPlaceholder: false,
      component,
      el
    })
    const image = (name, key, options = {}) =>
      field(key, SettingsImageInput, {
        field: name,
        iconOnly: true,
        title: text(key),
        hint: text(`${key}Help`),
        ...options
      })
    const card = (key, names) => {
      const title = `AppearanceSettings.${key}`
      const headerExtra = () => h(RestoreAppearance, { title, names, defaults: this.defaults })
      return [title, names, { subgroup: true, description: `${title}Help`, headerExtra }]
    }
    return {
      settings: null,
      defaults: {},
      failed: false,
      isDev: IS_DEV,
      themes: [],
      fields: [
        card('General', ['login_title', 'theme', 'footer_content']),
        card('Images', ['logo_index', 'logo_logout', 'favicon', 'login_image'])
      ],
      fieldsMeta: {
        login_title: field('Product', SettingsInput, {
          type: 'text',
          style: { '--settings-control-width': '320px' }
        }),
        theme: {
          ...field('Theme', SettingsSelect, { filterable: false, clearable: false }),
          type: 'select'
        },
        footer_content: field('Footer', SettingsTextEditor, {
          field: 'footer_content',
          title: text('Footer'),
          markdown: true
        }),
        logo_index: image('logo_index', 'WideLogo', { onBrand: true }),
        logo_logout: image('logo_logout', 'SmallLogo'),
        favicon: image('favicon', 'Favicon'),
        login_image: image('login_image', 'LoginImage', { previewTitle: text('LoginImagePreview') })
      }
    }
  },
  mounted() {
    this.load()
  },
  methods: {
    updateInterface,
    async load() {
      this.failed = false
      try {
        const [{ defaults = {}, ...settings }, themes] = await Promise.all([
          getInterfaceInfo(),
          previewThemes().catch(() => [])
        ])
        this.themes = themes
        this.defaults = defaults
        this.settings = settings
      } catch {
        this.failed = true
      }
    },
    setOptions(meta) {
      const locale = getI18nLocale()
      const language = locale.split('_')[0]
      this.fieldsMeta.theme.el.defaultOption =
        this.defaults.theme ?? meta.theme?.default ?? 'classic_green'
      this.fieldsMeta.footer_content.el.maxlength = meta.footer_content?.max_length
      this.fieldsMeta.theme.el.options = this.themes.length
        ? this.themes.map(({ name, display = {} }) => ({
            value: name,
            label: display[locale] || display[language] || display.en || display.zh || name
          }))
        : (meta.theme?.choices || []).map(({ value, label, display_name }) => ({
            value,
            label: label || display_name || value
          }))
      const max = meta.login_title?.max_length || 1024
      this.fieldsMeta.login_title.el.maxlength = max
      this.fieldsMeta.login_title.rules = [
        { max, message: this.$t('SettingsForm.MaxLength', { max }), trigger: 'blur' }
      ]
    },
    syncAppearance(saved, changes) {
      const current = this.$store.getters.publicSettings
      const appearance = { ...current.INTERFACE, ...saved }
      if (Object.hasOwn(changes, 'theme')) {
        const theme = this.themes.find((item) => item.name === saved.theme)
        appearance.theme_info = saved.theme_info || theme || {}
        this.$store.dispatch(
          'settings/changeThemeStyle',
          theme?.colors || appearance.theme_info.colors || {}
        )
      }
      this.$store.commit('settings/SET_PUBLIC_SETTINGS', { ...current, INTERFACE: appearance })
      if (Object.hasOwn(changes, 'login_title')) {
        document.title = `${this.$t('InterfaceSettings')} - ${appearance.login_title}`
      }
      if (Object.hasOwn(changes, 'favicon')) {
        const icon = document.querySelector("link[rel*='icon']")
        if (icon) icon.href = appearance.favicon
      }
    }
  }
}
</script>
