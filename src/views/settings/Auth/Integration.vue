<template>
  <SettingsFormPanel class="auth-integrations" :surface="false" alignment="start" max-width="100%">
    <SettingsCatalog
      v-model:query="query"
      class="auth-methods"
      :aria-label="$t('AuthIntegration')"
      :groups="groups"
      item-key="authKey"
      :hide-group-headings="singleCardGroups"
      :card-max-width="singleCardGroups ? 560 : 430"
      :search-placeholder="$t('AuthIntegrations.Search')"
      :search-width="280"
      actions-position="start"
      toolbar-divider
      toolbar-full-width
      collapsible-search
      search-shortcut
      show-shortcut-hint
      show-search-icon
      grouped
      equal-height
      :empty="!groups.length"
      :empty-text="
        status === 'enabled' && !query.trim()
          ? $t('AuthIntegrations.NoneEnabled')
          : $t('AuthIntegrations.NoMatches')
      "
    >
      <template #heading-actions>
        <SegmentedControl v-model="status" :aria-label="$t('Status')" :options="statusOptions">
          <template #default="{ item }">
            {{ item.label }}<span class="auth-methods__count">{{ item.count }}</span>
          </template>
        </SegmentedControl>
      </template>
      <template #item="{ item }">
        <AuthMethod
          :item="item"
          :saving="pending.has(item.authKey)"
          @open="$emit('open', item.name)"
          @disable="disableMethod(item)"
        />
      </template>
    </SettingsCatalog>
  </SettingsFormPanel>
</template>

<script>
import { SettingsCatalog, SettingsFormPanel } from '@/components/Settings'
import SegmentedControl from '@/components/Common/SegmentedControl'
import AuthMethod from './components/AuthMethod.vue'

const normalize = (value) => value.normalize('NFKC').toLocaleLowerCase()

export default {
  name: 'AuthIntegration',
  components: {
    SettingsCatalog,
    SettingsFormPanel,
    AuthMethod,
    SegmentedControl
  },
  props: {
    items: { type: Array, required: true }
  },
  emits: ['open'],
  data() {
    return {
      status: 'all',
      query: '',
      pending: new Set()
    }
  },
  computed: {
    statusOptions() {
      const total = this.items.length
      const enabled = this.items.filter((item) => item.enabled).length
      return [
        { value: 'all', label: this.$t('All'), count: total },
        { value: 'enabled', label: this.$t('Enabled'), count: enabled },
        { value: 'disabled', label: this.$t('AuthIntegrations.Disabled'), count: total - enabled }
      ]
    },
    singleCardGroups() {
      return this.groups.every((group) => group.count === 1)
    },
    groups() {
      const query = normalize(this.query.trim())
      const groups = [
        { id: 'directory', label: this.$t('AuthIntegrations.Directory') },
        { id: 'SSO', label: this.$t('SSO') },
        { id: 'collaboration', label: this.$t('AuthIntegrations.Collaboration') },
        { id: 'device', label: this.$t('AuthIntegrations.Device') }
      ]
      return groups
        .map(({ id, label }) => {
          const items = this.items.filter(
            (item) =>
              item.type === id &&
              (this.status === 'all' || item.enabled === (this.status === 'enabled')) &&
              normalize([label, item.title, item.name, item.description].join(' ')).includes(query)
          )
          return { id, label, items, count: items.length }
        })
        .filter((group) => group.count)
    }
  },
  methods: {
    async disableMethod({ authKey, enabled }) {
      if (!enabled || this.pending.has(authKey) || !this.$hasPerm('settings.change_auth')) {
        return
      }
      this.pending.add(authKey)
      try {
        await this.$store.dispatch('settings/updateAuthItemStatus', [authKey, false])
        this.$message.success(this.$t('UpdateSuccessMsg'))
      } catch (error) {
        // The request interceptor displays server errors. Network errors have no response.
        if (!error.response) this.$message.error(this.$t('UpdateErrorMsg'))
      } finally {
        this.pending.delete(authKey)
      }
    }
  }
}
</script>

<style scoped>
.auth-integrations {
  padding-top: 12px;
}

.auth-methods__count {
  margin-inline-start: 6px;
  color: var(--el-text-color-secondary);
  font-weight: 400;
  font-variant-numeric: tabular-nums;
}

@container settings-catalog (width < 400px) {
  .auth-methods :deep(.el-segmented__item) {
    padding-inline: 7px;
  }

  .auth-methods__count {
    margin-inline-start: 4px;
  }
}

.auth-integrations :deep(.settings-catalog__search .el-input__inner:placeholder-shown) {
  text-overflow: ellipsis;
}
</style>
