<template>
  <SettingsFormDialog
    ref="dialog"
    class="ldap-sync-settings"
    :visible="visible"
    :title="$t('SyncSetting')"
    :description="$t('LdapSettings.SyncHelp')"
    :form-config="config"
    :disabled="!$hasPerm('settings.change_auth')"
    width="560px"
    @update:visible="$emit('update:visible', $event)"
  />
</template>

<script>
import { markRaw, useId } from 'vue'
import { Required } from '@/components/Form/DataForm/rules'
import Select2 from '@/components/Form/FormFields/Select2.vue'
import { SettingsFormDialog, SettingsNumberInput } from '@/components/Settings'
import SettingsDialogTooltip from '@/components/Settings/SettingsDialogTooltip.vue'
import { crontab, is_periodic } from '@/components/const'

export default {
  name: 'SyncSettingDialog',
  components: { SettingsFormDialog },
  props: {
    visible: Boolean,
    category: {
      type: String,
      default: 'ldap',
      validator: (value) => ['ldap', 'ldap_ha'].includes(value)
    }
  },
  emits: ['update:visible'],
  setup() {
    return { periodicId: useId() }
  },
  data() {
    const ha = this.category === 'ldap_ha'
    const prefix = ha ? 'AUTH_LDAP_HA_SYNC_' : 'AUTH_LDAP_SYNC_'
    const orgs = prefix + 'ORG_IDS'
    const periodic = prefix + 'IS_PERIODIC'
    const cron = prefix + 'CRONTAB'
    const interval = prefix + 'INTERVAL'
    const receivers = prefix + 'RECEIVERS'
    const schedule = [periodic, cron, interval]
    const fields = [...schedule, receivers, orgs]
    const canSchedule = () => !ha || !is_periodic.hidden()
    const hideSchedule = (values) => !canSchedule() || !values[periodic]
    const syncOnly = (values) => _.pick(values, fields)

    const fieldsMeta = {
      [orgs]: {
        label: this.$t('LdapSettings.SyncToOrganizations'),
        helpTextAsTip: false,
        helpTextAsPlaceholder: false,
        component: markRaw(Select2),
        required: true,
        rules: [Required],
        hidden: (values) => hideSchedule(values) || !this.$hasLicense(),
        el: {
          multiple: true,
          popperClass: 'sync-setting-org',
          ajax: {
            url: '/api/v1/orgs/orgs/',
            transformOption: ({ name, id }) => ({ label: name, value: id })
          }
        }
      },
      [periodic]: {
        type: 'checkbox',
        label: this.$t('LdapSettings.ScheduleEnabled'),
        hidden: () => !canSchedule(),
        attrs: { class: 'settings-row--inline-checkbox', for: this.periodicId },
        el: { id: this.periodicId }
      },
      [cron]: {
        ...crontab,
        label: this.$t('LdapSettings.CronExpression'),
        preserveLabelCase: true,
        helpText: this.$t('LdapSettings.ScheduleHint'),
        component: markRaw(crontab.component),
        hidden: hideSchedule,
        on: {
          change: ([value], update) => {
            if (value) update({ [interval]: null })
          }
        }
      },
      [interval]: {
        label: this.$t('LdapSettings.SyncInterval'),
        component: markRaw(SettingsNumberInput),
        el: { unit: this.$t('Hour'), min: 1, showControls: false },
        hidden: hideSchedule,
        rules: [
          {
            validator: (_rule, value, done) => {
              if (value == null || value === '') {
                const expression = this.$refs.dialog.$refs.form.getValues()[cron]
                return done(
                  expression ? undefined : new Error(this.$t('RequireIntervalOrCrontabSetting'))
                )
              }
              const valid = Number.isInteger(Number(value)) && Number(value) >= 1
              done(valid ? undefined : new Error(this.$t('EnsureThisValueIsGreaterThanOrEqualTo1')))
            }
          }
        ],
        on: {
          change: ([value], update) => {
            if (value !== '' && value != null) update({ [cron]: '' })
          }
        }
      },
      [receivers]: {
        label: this.$t('LdapSettings.SyncRecipients'),
        hidden: hideSchedule,
        component: markRaw(Select2),
        el: {
          multiple: true,
          ajax: {
            url: '/api/v1/users/users/?fields_size=mini&oid=ROOT',
            transformOption: ({ name, username, id }) => ({
              label: name + ' (' + username + ')',
              value: id
            })
          }
        }
      }
    }

    for (const field of Object.values(fieldsMeta)) {
      field.helpTipComponent = markRaw(SettingsDialogTooltip)
    }

    return {
      config: {
        url: '/api/v1/settings/setting/?category=' + this.category,
        fields,
        fieldsMeta,
        dividers: [receivers],
        mutedControls: false,
        columnCount: 1,
        numericFields: [interval],
        unorderedFields: [orgs, receivers],
        submitVisibleFieldsOnly: true,
        afterGetFormValue: syncOnly,
        async performSubmit(changes) {
          const payload = syncOnly(changes)
          // Core validates a periodic schedule as a unit, including when the
          // user simply enables an existing interval or cron expression.
          if (schedule.some((name) => Object.hasOwn(payload, name))) {
            const values = this.getValues()
            if (values[periodic]) {
              payload[periodic] = true
              payload[cron] = values[cron] || ''
              payload[interval] = values[interval] ? Number(values[interval]) : null
            }
          }
          return syncOnly(await this.$axios.patch(this.iUrl, payload))
        }
      }
    }
  }
}
</script>

<style lang="scss">
.el-dialog.settings-dialog.ldap-sync-settings {
  .settings-form-grid.el-form {
    row-gap: 16px;
  }

  .settings-data-form .el-form-item:not(.settings-row--inline-checkbox) {
    .el-form-item__label {
      flex-basis: 100%;
    }

    &.is-required > .el-form-item__label::before {
      margin-inline-end: 4px;
      color: var(--el-color-danger);
      content: '*';
    }

    .el-form-item__content > .el-select {
      width: 100%;
    }
  }

  .el-input__wrapper,
  .el-select__wrapper {
    border-radius: var(--list-corner-radius, 4px);
    background: var(--el-bg-color);
  }
}
</style>
