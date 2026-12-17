<template>
  <SettingsForm
    layout="custom"
    url="/api/v1/settings/setting/?category=ticket"
    :fields="fields"
    :fields-meta="fieldsMeta"
    :numeric-fields="['TICKET_ATTACHMENT_RETENTION_DAYS', 'TICKET_AUTHORIZE_DEFAULT_TIME']"
    :can-submit="$hasPerm('settings.change_ticket')"
    :has-detail-in-msg="false"
    :after-get-remote-meta="setChoiceOptions"
    :after-save="syncPublicSettings"
  />
</template>

<script>
import {
  SettingsForm,
  SettingsRadioGroup,
  SettingsSelect,
  createSettingsNumberField
} from '@/components/Settings'
import * as _ from 'lodash-es'

export default {
  name: 'TicketSettings',
  components: { SettingsForm },
  data() {
    const text = (key) => this.$t(`TicketSettings.${key}`)
    const numberField = (max, unit) =>
      createSettingsNumberField(
        { min: 1, max, unit },
        this.$t('SettingsForm.IntegerRange', { min: 1, max })
      )
    const fieldsMeta = {
      TICKETS_ENABLED: {
        type: 'switch',
        attrs: { class: 'settings-row--switch' },
        label: text('Enable'),
        helpText: text('EnableHelp')
      },
      TICKETS_DIRECT_APPROVE: {
        type: 'switch',
        attrs: { class: 'settings-row--switch' },
        helpText: text('DirectApprovalHelp')
      },
      TICKET_ATTACHMENT_RETENTION_DAYS: {
        ...numberField(3650, this.$t('Days')),
        label: text('Retention'),
        helpDetails: text('RetentionDetails')
      },
      TICKET_APPLY_ASSET_SCOPE: {
        type: 'radio-group',
        component: SettingsRadioGroup,
        label: text('VisibleAssetScope'),
        attrs: { class: 'settings-row--radio' },
        el: { options: [] }
      },
      TICKET_AUTHORIZE_DEFAULT_TIME: {
        ...numberField(999999),
        attrs: { class: 'ticket-duration' },
        label: text('Duration'),
        helpDetails: text('DurationDetails')
      },
      TICKET_AUTHORIZE_DEFAULT_TIME_UNIT: {
        type: 'select',
        component: SettingsSelect,
        attrs: { class: 'ticket-duration-unit' },
        el: { options: [], clearable: false, filterable: false, preferStart: true },
        label: text('DurationUnit')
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
          'TicketSettings.General',
          ['TICKETS_ENABLED', 'TICKETS_DIRECT_APPROVE', 'TICKET_ATTACHMENT_RETENTION_DAYS'],
          { subgroup: true, description: 'TicketSettings.GeneralHelp' }
        ],
        [
          'TicketSettings.Authorization',
          [
            'TICKET_APPLY_ASSET_SCOPE',
            'TICKET_AUTHORIZE_DEFAULT_TIME',
            'TICKET_AUTHORIZE_DEFAULT_TIME_UNIT'
          ],
          { subgroup: true, description: 'TicketSettings.AuthorizationHelp' }
        ]
      ]
    }
  },
  methods: {
    setChoiceOptions(meta) {
      const scope = meta.TICKET_APPLY_ASSET_SCOPE
      if (scope) {
        const descriptions = {
          all: this.$t('TicketSettings.ScopeAllHelp'),
          permed: this.$t('TicketSettings.ScopePermittedHelp'),
          permed_valid: this.$t('TicketSettings.ScopeValidHelp')
        }
        this.fieldsMeta.TICKET_APPLY_ASSET_SCOPE.el.options = (scope.choices || []).map(
          (option) => ({
            ...option,
            description: descriptions[option.value]
          })
        )
        scope.help_text = ''
      }
      const unit = meta.TICKET_AUTHORIZE_DEFAULT_TIME_UNIT
      if (unit) {
        this.fieldsMeta.TICKET_AUTHORIZE_DEFAULT_TIME_UNIT.el.options = unit.choices || []
        unit.help_text = ''
      }
    },
    syncPublicSettings(saved, changes) {
      const current = this.$store.getters.publicSettings
      const updated = Object.keys(changes).filter((name) => Object.hasOwn(current, name))
      if (updated.length) {
        this.$store.commit('settings/SET_PUBLIC_SETTINGS', {
          ...current,
          ..._.pick({ ...changes, ...saved }, updated)
        })
      }
    }
  }
}
</script>

<style scoped lang="scss">
:deep(.settings-card__body:has(.ticket-duration-unit)) {
  --settings-number-control-width: 112px;
  container-type: inline-size;
  display: grid;
  grid-template-columns: minmax(0, 1fr) max-content;
  grid-auto-flow: row dense;
  align-items: start;
  row-gap: var(--settings-field-gap);
  column-gap: 8px;

  .settings-row--radio,
  .settings-auto-save-error {
    grid-column: 1 / -1;
  }

  .ticket-duration {
    grid-column: 1;
  }

  .ticket-duration-unit {
    grid-column: 2;

    .el-form-item__label {
      position: absolute;
      width: 1px !important;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  }
}

:deep(.settings-card[data-field-layout='stacked'] .settings-card__body:has(.ticket-duration-unit)) {
  grid-template-columns: minmax(0, var(--settings-number-control-width)) minmax(0, 1fr);

  .ticket-duration {
    // Only the number occupies the first track; its label and help use the full row.
    width: 100cqi;
  }

  .ticket-duration-unit {
    justify-self: start;
    // The adjacent number moves below its 24px label and the standard 5px row gap.
    padding-block-start: 29px;
  }
}
</style>
