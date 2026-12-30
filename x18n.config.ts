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
    keysInUse: [
      // Embedded in index.html before Vue and its locale bundle load.
      'PageLoading',
      // Dynamic failure and action maps in ChatAi/utils/failurePresentation.js.
      'ChatAIFailureModelContextExceeded',
      'ChatAIFailureReduceInput',
      // Dialog translates the confirm-title key passed by SetVariableDialog.
      'OpsRunOptions.ConfirmRun',
      // Settings renderers translate these description and section keys at runtime.
      'PersonalSecurity.FileSummary',
      'PersonalSecurity.FileDetails',
      'ProfileLoginPassword.Description',
      'HelpMenu',
      'SettingsForm.BasicSection'
    ]
  }
})
