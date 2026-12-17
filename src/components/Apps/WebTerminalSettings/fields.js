import {
  SettingsCheckboxGroup,
  SettingsRadioGroup,
  SettingsSelect,
  createSettingsNumberField
} from '@/components/Settings'
import { terminalThemeOptions } from '@/utils/terminal-theme'

// The system defaults and personal preferences use the same terminal controls.
// The caller maps its API's field names to the unprefixed preference keys.
export function createTerminalFields(t, meta, { system = false } = {}) {
  const text = (key) => t(`WebTerminalSettings.${key}`)
  const switchField = (key) => ({
    type: 'switch',
    attrs: { class: 'settings-row--switch' },
    label: text(key),
    helpText: text(`${key}Help`)
  })
  const selectField = (key, options = [], props = {}) => ({
    type: 'select',
    component: SettingsSelect,
    label: text(key),
    el: { options, filterable: false, clearable: false, ...props }
  })
  const withDescriptions = (options = [], descriptions) =>
    options.map((option) => ({ ...option, description: descriptions[option.value] }))
  const fontSize = {
    min: meta.character_terminal_font_size?.min_value ?? 1,
    max: meta.character_terminal_font_size?.max_value ?? (system ? 9999 : 100)
  }
  const fields = {
    applet_connection_method: {
      ...selectField('Applet', meta.applet_connection_method?.choices),
      helpText: text('AppletHelp')
    },
    file_name_conflict_resolution: {
      type: 'radio-group',
      component: SettingsRadioGroup,
      attrs: { class: 'settings-row--radio' },
      label: text('FileConflict'),
      el: {
        options: withDescriptions(meta.file_name_conflict_resolution?.choices, {
          replace: text('ReplaceHelp'),
          suffix: text('SuffixHelp')
        })
      }
    },
    terminal_theme_name: selectField('Theme', terminalThemeOptions, {
      filterable: true,
      style: { minWidth: 'min(100%, var(--settings-number-control-width, 144px))' }
    }),
    character_terminal_font_size: {
      ...createSettingsNumberField(
        {
          ...fontSize,
          unit: 'px',
          presets: [10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 28, 32],
          defaultOption: system ? 14 : undefined
        },
        t('SettingsForm.IntegerRange', fontSize)
      ),
      label: text('FontSize')
    },
    is_backspace_as_ctrl_h: switchField('Backspace'),
    is_right_click_quickly_paste: switchField('QuickPaste'),
    rdp_resolution: selectField('Resolution', meta.rdp_resolution?.choices),
    rdp_color_quality: selectField('ColorDepth', meta.rdp_color_quality?.choices),
    keyboard_layout: {
      ...selectField('Keyboard', meta.keyboard_layout?.choices, {
        filterable: true,
        defaultOption: system ? 'en-us-qwerty' : undefined
      }),
      helpText: text('KeyboardHelp')
    },
    rdp_smart_size: {
      ...switchField('SmartSizing'),
      el: { activeValue: '1', inactiveValue: '0' }
    },
    rdp_client_option: {
      type: 'checkbox-group',
      component: SettingsCheckboxGroup,
      label: text('ClientOptions'),
      helpText: '',
      attrs: { class: 'settings-row--wide' },
      el: {
        description: text('ClientOptionsHelp'),
        options: withDescriptions(meta.rdp_client_option?.choices, {
          full_screen: text('FullScreenHelp'),
          multi_screen: text('MultiScreenHelp'),
          drives_redirect: text('DrivesRedirectHelp'),
          remote_microphone: text('RemoteMicrophoneHelp')
        })
      }
    }
  }
  for (const field of Object.values(fields)) {
    field.helpTextAsTip = false
    field.helpTextAsPlaceholder = false
  }
  return fields
}
