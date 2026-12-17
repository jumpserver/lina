<template>
  <SettingsForm
    layout="custom"
    url="/api/v1/settings/setting/?category=luna"
    :fields="fields"
    :fields-meta="fieldsMeta"
    :numeric-fields="['LUNA_DEFAULT_CHARACTER_TERMINAL_FONT_SIZE']"
    :unordered-fields="['LUNA_DEFAULT_RDP_CLIENT_OPTION']"
    :dividers="['LUNA_DEFAULT_IS_BACKSPACE_AS_CTRL_H', 'LUNA_DEFAULT_RDP_CLIENT_OPTION']"
    :can-submit="$hasPerm('settings.change_terminal')"
    :has-detail-in-msg="false"
    :after-get-remote-meta="setTerminalFields"
    :clean-form-value="cleanFormValue"
  />
</template>

<script>
import { SettingsForm } from '@/components/Settings'
import { createTerminalFields } from '@/components/Apps/WebTerminalSettings/fields'

const prefix = 'LUNA_DEFAULT_'

export default {
  name: 'LunaSetting',
  components: { SettingsForm },
  data() {
    return {
      fieldsMeta: {},
      fields: [
        [
          'WebTerminalSettings.General',
          ['LUNA_DEFAULT_APPLET_CONNECTION_METHOD', 'LUNA_DEFAULT_FILE_NAME_CONFLICT_RESOLUTION'],
          { subgroup: true, description: 'WebTerminalSettings.GeneralHelp' }
        ],
        [
          'WebTerminalSettings.CommandLine',
          [
            'LUNA_DEFAULT_TERMINAL_THEME_NAME',
            'LUNA_DEFAULT_CHARACTER_TERMINAL_FONT_SIZE',
            'LUNA_DEFAULT_IS_BACKSPACE_AS_CTRL_H',
            'LUNA_DEFAULT_IS_RIGHT_CLICK_QUICKLY_PASTE'
          ],
          { subgroup: true, description: 'WebTerminalSettings.CommandLineHelp' }
        ],
        [
          'WebTerminalSettings.Desktop',
          [
            'LUNA_DEFAULT_RDP_RESOLUTION',
            'LUNA_DEFAULT_RDP_COLOR_QUALITY',
            'LUNA_DEFAULT_KEYBOARD_LAYOUT',
            'LUNA_DEFAULT_RDP_SMART_SIZE',
            'LUNA_DEFAULT_RDP_CLIENT_OPTION'
          ],
          { subgroup: true, description: 'WebTerminalSettings.DesktopHelp', compact: true }
        ]
      ]
    }
  },
  methods: {
    setTerminalFields(meta) {
      const options = Object.fromEntries(
        Object.entries(meta)
          .filter(([name]) => name.startsWith(prefix))
          .map(([name, field]) => [name.slice(prefix.length).toLowerCase(), field])
      )
      // AutoDataForm generates fields immediately after this synchronous hook.
      const fields = createTerminalFields(this.$t, options, { system: true })
      for (const [name, field] of Object.entries(fields)) {
        this.fieldsMeta[prefix + name.toUpperCase()] = field
      }
    },
    cleanFormValue(values) {
      const size = values.LUNA_DEFAULT_CHARACTER_TERMINAL_FONT_SIZE
      if (size !== undefined) values.LUNA_DEFAULT_CHARACTER_TERMINAL_FONT_SIZE = Number(size)
      return values
    }
  }
}
</script>
