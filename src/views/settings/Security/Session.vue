<template>
  <SettingsForm v-bind="config" />
</template>

<script>
import {
  SettingsForm,
  SettingsTextEditor,
  SettingsColorPicker,
  createSettingsDurationField,
  createSettingsNumberField
} from '@/components/Settings'

export default {
  name: 'SessionSecurity',
  components: { SettingsForm },
  data() {
    const text = (key) => this.$t(`SecuritySessionLayout.${key}`)
    const licensed = this.$store.getters.hasValidLicense
    const numberField = (label, min, max, unit) => ({
      ...createSettingsNumberField(
        { min, max, unit, ...(['px', '°'].includes(unit) ? { unitWidth: '2ch' } : {}) },
        min === undefined
          ? this.$t('SettingsForm.Integer')
          : this.$t('SettingsForm.IntegerRange', { min, max })
      ),
      label: text(label)
    })
    const variables = [
      { name: 'userId', label: this.$t('userId'), default: '00000000-0000-0000-0000-000000000001' },
      { name: 'name', label: this.$t('name'), default: 'Alex Chen' },
      { name: 'userName', label: this.$t('userName'), default: 'alex' },
      { name: 'currentTime', label: this.$t('currentTime'), default: '2025-06-01 12:00:00' }
    ]
    const sessionVariables = [
      ...variables,
      {
        name: 'assetId',
        label: this.$t('assetId'),
        default: '00000000-0000-0000-0000-000000000001'
      },
      { name: 'assetName', label: this.$t('assetName'), default: 'server-01' },
      { name: 'assetAddress', label: this.$t('assetAddress'), default: '192.168.1.1' }
    ]
    const variableField = (field, label, options) => ({
      component: SettingsTextEditor,
      label: text(label),
      helpText: '',
      el: {
        field,
        title: text(label),
        variables: options,
        description: this.$tm('SecuritySessionLayout.VariableHelp'),
        descriptionHighlights: ['${key}', this.$t('SettingsForm.ViewVariables')]
      }
    })
    const config = {
      url: '/api/v1/settings/setting/?category=security_session',
      hasDetailInMsg: false,
      fields: [
        [
          'SecuritySessionLayout.Duration',
          ['SECURITY_MAX_IDLE_TIME', 'SECURITY_MAX_SESSION_TIME'],
          { subgroup: true, description: 'SecuritySessionLayout.DurationHelp' }
        ],
        [
          'SecuritySessionLayout.Collaboration',
          ['SECURITY_SESSION_SHARE', 'VIEW_ASSET_ONLINE_SESSION_INFO'],
          { subgroup: true, description: 'SecuritySessionLayout.CollaborationHelp' }
        ],
        [
          'SecuritySessionLayout.AuthorizationExpiry',
          ['SECURITY_ASSET_PERMISSION_EXPIRE_WARNING_MINUTES'],
          { subgroup: true, description: 'SecuritySessionLayout.AuthorizationExpiryHelp' }
        ],
        [
          'SecuritySessionLayout.WatermarkSettings',
          [
            'SECURITY_WATERMARK_ENABLED',
            ...(licensed
              ? [
                  'SECURITY_WATERMARK_SESSION_CONTENT',
                  'SECURITY_WATERMARK_CONSOLE_CONTENT',
                  'SECURITY_WATERMARK_COLOR',
                  'SECURITY_WATERMARK_FONT_SIZE',
                  'SECURITY_WATERMARK_WIDTH',
                  'SECURITY_WATERMARK_HEIGHT',
                  'SECURITY_WATERMARK_ROTATE'
                ]
              : [])
          ],
          { subgroup: true, description: 'SecuritySessionLayout.WatermarkSettingsHelp' }
        ]
      ],
      dividers: licensed ? ['SECURITY_WATERMARK_COLOR'] : [],
      numericFields: [
        'SECURITY_MAX_IDLE_TIME',
        'SECURITY_MAX_SESSION_TIME',
        'SECURITY_ASSET_PERMISSION_EXPIRE_WARNING_MINUTES',
        'SECURITY_WATERMARK_FONT_SIZE',
        'SECURITY_WATERMARK_WIDTH',
        'SECURITY_WATERMARK_HEIGHT',
        'SECURITY_WATERMARK_ROTATE'
      ],
      fieldsMeta: {
        SECURITY_MAX_IDLE_TIME: createSettingsDurationField(this.$t, {
          label: text('IdleTimeout'),
          baseUnit: 'minute'
        }),
        SECURITY_MAX_SESSION_TIME: createSettingsDurationField(this.$t, {
          label: text('SessionTimeout'),
          baseUnit: 'hour'
        }),
        SECURITY_ASSET_PERMISSION_EXPIRE_WARNING_MINUTES: {
          ...numberField('AuthorizationExpiryWarning', 0, 99999, this.$t('Minutes')),
          helpText: text('AuthorizationExpiryWarningHelp')
        },
        SECURITY_WATERMARK_ENABLED: { label: text('EnableWatermark') },
        SECURITY_WATERMARK_SESSION_CONTENT: variableField(
          'SECURITY_WATERMARK_SESSION_CONTENT',
          'SessionContent',
          sessionVariables
        ),
        SECURITY_WATERMARK_CONSOLE_CONTENT: variableField(
          'SECURITY_WATERMARK_CONSOLE_CONTENT',
          'ConsoleContent',
          variables
        ),
        SECURITY_WATERMARK_FONT_SIZE: numberField('FontSize', 1, 100, 'px'),
        SECURITY_WATERMARK_WIDTH: numberField('Width', undefined, undefined, 'px'),
        SECURITY_WATERMARK_HEIGHT: numberField('Height', undefined, undefined, 'px'),
        SECURITY_WATERMARK_ROTATE: numberField('Rotation', undefined, undefined, '°'),
        SECURITY_WATERMARK_COLOR: {
          component: SettingsColorPicker,
          autoSaveTrigger: 'change',
          el: {
            predefine: [
              'rgba(128, 128, 128, 0.25)',
              'rgba(0, 0, 0, 0.15)',
              'rgba(255, 255, 255, 0.2)',
              'rgba(176, 176, 176, 0.3)',
              'rgba(91, 155, 213, 0.25)',
              'rgba(192, 80, 77, 0.2)',
              'rgba(112, 173, 71, 0.2)',
              'rgba(255, 192, 0, 0.18)'
            ]
          }
        }
      },
      afterSave: (response, changes) => {
        const watermark = {}
        for (const field of Object.keys(changes)) {
          if (field.startsWith('SECURITY_WATERMARK_')) {
            watermark[field] = response?.[field] ?? changes[field]
          }
        }
        if (Object.keys(watermark).length) {
          this.$store.commit('settings/SET_WATERMARK_SETTINGS', watermark)
        }
      }
    }
    const switches = new Set([
      'SECURITY_SESSION_SHARE',
      'VIEW_ASSET_ONLINE_SESSION_INFO',
      'SECURITY_WATERMARK_ENABLED'
    ])
    for (const [, fields] of config.fields) {
      for (const name of fields) {
        config.fieldsMeta[name] = {
          helpTextAsTip: false,
          helpTextAsPlaceholder: false,
          ...(switches.has(name)
            ? { type: 'switch', attrs: { class: 'settings-row--switch' } }
            : {}),
          ...config.fieldsMeta[name]
        }
      }
    }
    return { config }
  }
}
</script>
