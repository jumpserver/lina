<template>
  <SettingsDialogTooltip
    placement="top-start"
    :max-lines="10"
    :show-after="180"
    :disabled="visible || !selectedIds.length"
    popper-class="ldap-import-org-tooltip"
  >
    <template #content>
      <ul class="ldap-import-org-names">
        <li v-for="id in selectedIds" :key="id">{{ orgName(id) }}</li>
      </ul>
    </template>
    <button
      type="button"
      class="settings-dialog-link ldap-import-dialog__org"
      :disabled="disabled"
      aria-haspopup="dialog"
      :aria-expanded="visible"
      @click="open"
    >
      {{ triggerLabel }}
    </button>
  </SettingsDialogTooltip>
  <SettingsDialog
    v-if="visible"
    v-model:visible="visible"
    class="ldap-import-org-picker"
    :title="$t('LdapSettings.ChooseOrgs')"
    width="440px"
    align-center
    @cancel="visible = false"
    @confirm="confirm"
  >
    <div class="ldap-import-org-picker__search">
      <Select2
        ref="search"
        :ajax="orgOptions"
        :disabled-values="draftIds"
        :multiple="true"
        :reserve-keyword="true"
        :show-select-all="false"
        :placeholder="$t('LdapSettings.SearchOrgs')"
        :aria-label="$t('LdapSettings.SearchOrgs')"
        @change-options="add"
      />
    </div>
    <SettingsList
      :items="selectedOrgs"
      :columns="[{ key: 'name', label: $t('LdapSettings.SelectedOrgs') }]"
      :messages="{ empty: $t('LdapSettings.RequireOrg') }"
      :show-search="false"
      :show-refresh="false"
      :max-visible-rows="6"
      :action-label="$t('Remove')"
      action-tone="danger"
      @action="remove"
    />
  </SettingsDialog>
</template>

<script>
import SettingsDialogTooltip from '@/components/Settings/SettingsDialogTooltip.vue'
import Select2 from '@/components/Form/FormFields/Select2.vue'
import { SettingsDialog, SettingsList } from '@/components/Settings'
import { DEFAULT_ORG_ID, GLOBAL_ORG_ID, SYSTEM_ORG_ID } from '@/utils/jms/org'

export default {
  name: 'ImportOrgPicker',
  inheritAttrs: false,
  components: { SettingsDialogTooltip, Select2, SettingsDialog, SettingsList },
  props: {
    modelValue: { type: Array, default: () => [] },
    disabled: Boolean
  },
  emits: ['update:modelValue'],
  data() {
    return {
      visible: false,
      draftIds: [],
      names: new Map(),
      orgOptions: {
        url: '/api/v1/orgs/orgs/',
        filterOption: ({ value }) => ![SYSTEM_ORG_ID, GLOBAL_ORG_ID].includes(value)
      }
    }
  },
  computed: {
    selectedIds() {
      return this.modelValue || []
    },
    triggerLabel() {
      const count = ` (${this.selectedIds.length})`
      return this.$t('LdapSettings.ImportOrgCount', { count })
    },
    selectedOrgs() {
      return this.draftIds.map((id) => ({ id, name: this.orgName(id) }))
    }
  },
  watch: {
    selectedIds: {
      immediate: true,
      async handler(ids) {
        const orgs = this.$store.getters.consoleOrgs || []
        const missing = ids.filter((id) => {
          if (this.names.has(id)) return false
          const org = orgs.find((item) => item.id === id)
          if (org) this.names.set(id, org.name)
          return !org
        })
        if (!missing.length) return
        try {
          const data = await this.$axios.get(this.orgOptions.url, {
            params: { id__in: missing.join(','), limit: missing.length }
          })
          for (const org of data.results || data) this.names.set(org.id, org.name)
        } catch {
          // Keep the current IDs intact when names are not accessible.
        }
      }
    }
  },
  methods: {
    orgName(id) {
      return this.names.get(id) || (id === DEFAULT_ORG_ID ? this.$t('LdapSettings.DefaultOrg') : id)
    },
    open() {
      if (this.disabled || this.visible) return
      this.draftIds = [...this.selectedIds]
      this.visible = true
    },
    add([option]) {
      if (!option || this.draftIds.includes(option.value)) return
      this.names.set(option.value, option.label)
      this.draftIds.unshift(option.value)
      this.$refs.search.clearSelected()
    },
    remove({ ids }) {
      this.draftIds = this.draftIds.filter((id) => !ids.includes(id))
    },
    confirm() {
      if (!this.draftIds.length) {
        return this.$message.warning(this.$t('LdapSettings.RequireOrg'))
      }
      this.$emit('update:modelValue', [...this.draftIds])
      this.visible = false
    }
  }
}
</script>

<style lang="scss">
.ldap-import-org-names {
  margin: 0;
  padding: 0;
  list-style: none;
}

.settings-dialog-link.ldap-import-dialog__org {
  font-size: 13px;

  &:disabled {
    color: var(--el-text-color-disabled);
    cursor: not-allowed;
    text-decoration: none;
  }
}

.el-dialog.settings-dialog.ldap-import-org-picker {
  .ldap-import-org-picker__search,
  > .el-dialog__footer > .dialog-footer {
    // Match the list viewport's inner scrollbar gutter across all three rows.
    width: 100%;
    overflow: hidden;
    scrollbar-gutter: stable;
  }

  .settings-list {
    width: 100%;
  }

  .select2 {
    width: 100%;
    margin-bottom: 12px;
  }

  .el-select__wrapper {
    min-height: 30px;
    padding-inline: 10px;
    background: var(--el-bg-color);
    border-radius: var(--list-corner-radius, 4px);
  }

  .settings-list__table .settings-list__action {
    min-width: 88px;
    text-align: center;

    .el-button {
      height: 26px;
      min-height: 26px;
      font-weight: 400;
    }
  }
}
</style>
