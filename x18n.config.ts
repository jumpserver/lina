import { defineConfig } from '@x18n/core'

export default defineConfig({
  sourceLocale: 'en',
  resources: [
    {
      pattern: 'src/i18n/langs/{locale}.json'
    }
  ],
  presets: ['vue-i18n'],
  usage: {
    // Settings renderers translate these description and section keys at runtime.
    keysInUse: [
      'PersonalSecurity.FileSummary',
      'PersonalSecurity.FileDetails',
      'ProfileLoginPassword.Description',
      'SettingsForm.BasicSection'
    ]
  }
})
