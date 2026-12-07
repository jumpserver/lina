<template>
  <SettingsForm
    url="/api/v1/settings/setting/?category=luna"
    :fields="fields"
    :fields-meta="fieldsMeta"
    :numeric-fields="['LUNA_DEFAULT_CHARACTER_TERMINAL_FONT_SIZE']"
    :unordered-fields="['LUNA_DEFAULT_RDP_CLIENT_OPTION']"
    :dividers="['LUNA_DEFAULT_IS_BACKSPACE_AS_CTRL_H', 'LUNA_DEFAULT_RDP_CLIENT_OPTION']"
    :can-submit="$hasPerm('settings.change_terminal')"
    :has-detail-in-msg="false"
    :after-get-remote-meta="setChoiceOptions"
    :clean-form-value="cleanFormValue"
  />
</template>

<script>
import {
  SettingsCheckboxGroup,
  SettingsForm,
  SettingsRadioGroup,
  SettingsSelect,
  createSettingsNumberField
} from '@/components/Settings'
import { terminalThemeOptions } from '@/utils/terminal-theme'

export default {
  name: 'LunaSetting',
  components: { SettingsForm },
  data() {
    const text = (key) => this.$t(`WebTerminalSettings.${key}`)
    const switchField = (key) => ({
      type: 'switch',
      attrs: { class: 'settings-row--switch' },
      label: text(key),
      helpText: text(`${key}Help`)
    })
    const selectField = (key, props = {}) => ({
      type: 'select',
      component: SettingsSelect,
      label: text(key),
      el: { options: [], filterable: false, clearable: false, ...props }
    })
    const fontSize = { min: 1, max: 9999 }
    const fieldsMeta = {
      LUNA_DEFAULT_APPLET_CONNECTION_METHOD: {
        ...selectField('Applet'),
        helpText: text('AppletHelp')
      },
      LUNA_DEFAULT_FILE_NAME_CONFLICT_RESOLUTION: {
        type: 'radio-group',
        component: SettingsRadioGroup,
        attrs: { class: 'settings-row--radio' },
        label: text('FileConflict'),
        el: { options: [] }
      },
      LUNA_DEFAULT_TERMINAL_THEME_NAME: selectField('Theme', {
        filterable: true,
        style: { minWidth: 'min(100%, var(--settings-number-control-width, 144px))' },
        options: terminalThemeOptions
      }),
      LUNA_DEFAULT_CHARACTER_TERMINAL_FONT_SIZE: {
        ...createSettingsNumberField(
          {
            ...fontSize,
            unit: 'px',
            presets: [10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 28, 32],
            defaultOption: 14
          },
          this.$t('SettingsForm.IntegerRange', fontSize)
        ),
        label: text('FontSize')
      },
      LUNA_DEFAULT_IS_BACKSPACE_AS_CTRL_H: switchField('Backspace'),
      LUNA_DEFAULT_IS_RIGHT_CLICK_QUICKLY_PASTE: switchField('QuickPaste'),
      LUNA_DEFAULT_RDP_RESOLUTION: selectField('Resolution'),
      LUNA_DEFAULT_RDP_COLOR_QUALITY: selectField('ColorDepth'),
      LUNA_DEFAULT_KEYBOARD_LAYOUT: {
        ...selectField('Keyboard', { filterable: true, defaultOption: 'en-us-qwerty' }),
        helpText: text('KeyboardHelp')
      },
      LUNA_DEFAULT_RDP_SMART_SIZE: {
        ...switchField('SmartSizing'),
        el: { activeValue: '1', inactiveValue: '0' }
      },
      LUNA_DEFAULT_RDP_CLIENT_OPTION: {
        type: 'checkbox-group',
        component: SettingsCheckboxGroup,
        label: text('ClientOptions'),
        attrs: { class: 'settings-row--wide' },
        el: { description: text('ClientOptionsHelp'), options: [] }
      }
    }
    for (const field of Object.values(fieldsMeta)) {
      field.helpTextAsTip = false
      field.helpTextAsPlaceholder = false
    }
    return {
      fieldsMeta,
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
    setChoiceOptions(meta) {
      for (const [name, field] of Object.entries(this.fieldsMeta)) {
        if (field.type === 'select' && meta[name]?.choices) field.el.options = meta[name].choices
      }
      const conflictDescriptions = {
        replace: this.$t('WebTerminalSettings.ReplaceHelp'),
        suffix: this.$t('WebTerminalSettings.SuffixHelp')
      }
      const clientDescriptions = {
        full_screen: this.$t('WebTerminalSettings.FullScreenHelp'),
        multi_screen: this.$t('WebTerminalSettings.MultiScreenHelp'),
        drives_redirect: this.$t('WebTerminalSettings.DrivesRedirectHelp'),
        remote_microphone: this.$t('WebTerminalSettings.RemoteMicrophoneHelp')
      }
      const setDescriptions = (name, descriptions) => {
        this.fieldsMeta[name].el.options = (meta[name]?.choices || []).map((option) => ({
          ...option,
          description: descriptions[option.value]
        }))
      }
      setDescriptions('LUNA_DEFAULT_FILE_NAME_CONFLICT_RESOLUTION', conflictDescriptions)
      setDescriptions('LUNA_DEFAULT_RDP_CLIENT_OPTION', clientDescriptions)
    },
    cleanFormValue(values) {
      const size = values.LUNA_DEFAULT_CHARACTER_TERMINAL_FONT_SIZE
      if (size !== undefined) values.LUNA_DEFAULT_CHARACTER_TERMINAL_FONT_SIZE = Number(size)
      return values
    }
  }
}
</script>
