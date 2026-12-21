<template>
  <div class="account-match">
    <div class="account-match__row">
      <div v-if="hasSelection" class="selected-accounts">
        <el-tag
          v-for="(item, index) in modelValue"
          :key="item.id || accountLabel(item)"
          :closable="!disabled"
          @close="update(modelValue.filter((_, i) => i !== index))"
          >{{ accountLabel(item) }}</el-tag
        >
      </div>
      <TagInput
        v-else
        :key="mode"
        :model-value="modelValue"
        :disabled="disabled"
        :placeholder="regex ? $t('Regex') : $t('Input')"
        @keydown.enter.stop.prevent
        @update:model-value="update"
      />
      <el-tooltip
        v-if="canPreview"
        :disabled="$hideButtonTooltips"
        :content="$t('ChangeSecretMatchPreview')"
        placement="top"
      >
        <el-button
          class="account-match__preview"
          native-type="button"
          :aria-label="$t('ChangeSecretMatchPreview')"
          :loading="loading"
          @click="preview"
        >
          <el-icon v-if="!loading"><View /></el-icon>
        </el-button>
      </el-tooltip>
    </div>
    <div v-if="standaloneStar" role="alert" class="pattern-error">
      {{ $t('ChangeSecretMatchStar') }}
    </div>
    <div v-else-if="regex" class="help-block">{{ $t('ChangeSecretMatchHint') }}</div>
    <div v-if="mode === 'exclude' || mode === 'regex_exclude'" class="warning">
      {{ $t('ChangeSecretMatchWarning') }}
    </div>
    <div v-if="operation === 'push-account'" class="help-block">
      {{ mode === 'exact' ? $t('PushAccountHelpText') : $t('PushMatchExisting') }}
    </div>
    <div v-if="operation === 'verify-account' && mode === 'exact'" class="help-block">
      {{ $t('ConnectivityAccountsHelp') }}
    </div>
    <ResourceSelectDialog
      v-if="result"
      visible
      :url="previewUrl"
      :title="$t('ChangeSecretMatchPreview')"
      :preview-table="previewTable"
      :columns="Object.keys(previewColumns)"
      :columns-show="columnsShow"
      :columns-meta="previewColumns"
      @update:visible="!$event && resetPreview()"
    >
      <template #header-extra>
        <span class="preview-summary">{{ $t('ChangeSecretMatchSummary', summary) }}</span>
        <span v-if="legacy && result.accounts > result.results.length" class="warning">
          {{ $t('ChangeSecretMatchLimited', { count: result.results.length }) }}
        </span>
      </template>
    </ResourceSelectDialog>
  </div>
</template>

<script>
import { useFormItem } from 'element-plus'
import { TagInput } from '@/components/Form/FormFields'
import ResourceSelectDialog from '@/components/Form/FormFields/ResourceSelect/dialog.vue'
import { choiceValue } from '@/api/applicationCredential'
import { accountLabel } from './accountMatch'

export default {
  name: 'AccountMatchInput',
  components: { ResourceSelectDialog, TagInput },
  inheritAttrs: false,
  props: {
    modelValue: { type: Array, default: () => [] },
    operation: { type: String, required: true },
    disabled: Boolean
  },
  emits: ['update:modelValue'],
  setup() {
    return { form: useFormItem().form }
  },
  data() {
    return {
      result: null,
      loading: false,
      requestId: 0,
      summary: null,
      columnsShow: {
        default: ['asset', 'username', 'address'],
        min: ['asset', 'username']
      },
      previewTable: {
        hasSelection: true,
        request: this.requestPage,
        metadata: async () => ({
          actions: { GET: this.previewColumns },
          search: { operators: ['icontains_any'] }
        })
      }
    }
  },
  computed: {
    previewUrl() {
      return `/api/v1/accounts/${this.operation}-automations/preview/`
    },
    previewColumns() {
      return {
        asset: { label: this.$t('AssetName'), showOverflowTooltip: true },
        username: { label: this.$t('Username'), showOverflowTooltip: true },
        address: { label: this.$t('IP'), showOverflowTooltip: true }
      }
    },
    canPreview() {
      return !this.disabled && this.$hasPerm('accounts.view_account')
    },
    mode() {
      return choiceValue(this.form.model.account_match_mode) || 'exact'
    },
    regex() {
      return ['regex', 'regex_exclude'].includes(this.mode)
    },
    standaloneStar() {
      return this.regex && this.modelValue.includes('*')
    },
    hasSelection() {
      return this.mode === 'exact' && typeof this.modelValue[0] === 'object'
    },
    scope() {
      const data = this.form.model
      return {
        assets: data.assets || [],
        nodes: data.nodes || [],
        secret_type: choiceValue(data.secret_type),
        account_match_mode: this.mode,
        accounts: this.modelValue
      }
    },
    legacy() {
      return this.result && this.result.offset == null
    },
    scopeKey() {
      return JSON.stringify(this.scope)
    }
  },
  watch: {
    scopeKey() {
      this.resetPreview()
    }
  },
  methods: {
    accountLabel,
    update(value) {
      this.$emit('update:modelValue', value)
    },
    resetPreview() {
      this.summary = null
      this.requestId++
      this.loading = false
      this.result = null
    },
    async preview() {
      if (this.loading || this.standaloneStar) return
      if (
        !this.modelValue.length &&
        !(this.operation === 'verify-account' && this.mode === 'exact')
      ) {
        if (this.operation === 'verify-account') this.$message.warning(this.$t('Required'))
        this.form.validateField('accounts').catch(() => {})
        return
      }
      if (!this.scope.assets.length && !this.scope.nodes.length) {
        this.$message.warning(this.$t('PleaseSelectAssetOrNode'))
        return
      }
      const id = ++this.requestId
      this.loading = true
      try {
        const result = await this.fetchPage(0, 10, '')
        if (id !== this.requestId) return
        if (result.offset == null && result.results.length && !('address' in result.results[0])) {
          await this.enrichLegacyRows(result.results)
          if (id !== this.requestId) return
        }
        for (const row of result.results) {
          row.id ??= JSON.stringify([row.asset, row.username])
        }
        this.summary = result
        this.result = result
      } catch {
        // The shared request interceptor displays validation errors.
      } finally {
        if (id === this.requestId) this.loading = false
      }
    },
    async enrichLegacyRows(rows) {
      // Old preview responses contain only asset names and usernames. Never add
      // rows from the lookup to the preview or match on username alone.
      const params = {
        asset_name__in: [...new Set(rows.map((row) => row.asset))].join(','),
        username__in: [...new Set(rows.map((row) => row.username))].join(','),
        secret_type: this.scope.secret_type,
        limit: 100
      }
      try {
        const data = await this.$axios.get('/api/v1/accounts/accounts/', {
          params,
          disableFlashErrorMsg: true
        })
        for (const row of rows) {
          const account = data.results.find(
            (item) =>
              item.asset?.name === row.asset &&
              item.username === row.username &&
              choiceValue(item.secret_type) === params.secret_type
          )
          if (account) row.address = account.asset.address
        }
      } catch {
        // Keep the original preview usable if optional metadata is unavailable.
      }
    },
    fetchPage(offset, limit, search, signal) {
      const payload = { ...this.scope, search, limit, offset }
      // Older servers accept only one expression.
      if (this.operation === 'change-secret' && this.regex && payload.accounts.length > 1) {
        const combined = payload.accounts.map((pattern) => `(?:${pattern})`).join('|')
        if (combined.length <= 256) payload.accounts = [combined]
      }
      return this.$axios.post(this.previewUrl, payload, { signal })
    },
    async requestPage(url, config = {}) {
      const params = {
        ...config.params,
        ...Object.fromEntries(new URL(url, location.origin).searchParams)
      }
      const offset = Number(params.offset || 0)
      const limit = Number(params.limit || 10)
      const search = String(params.search || '').trim()
      let page = this.result
      if (this.legacy) {
        const term = search.toLowerCase()
        const matches = page.results.filter((row) =>
          [row.username, row.asset, row.address].some((value) =>
            value?.toLowerCase().includes(term)
          )
        )
        this.summary = search
          ? { accounts: matches.length, assets: new Set(matches.map((row) => row.asset)).size }
          : page
        return { data: { count: matches.length, results: matches.slice(offset, offset + limit) } }
      }
      if (offset || limit !== 10 || search) {
        page = await this.fetchPage(offset, limit, search, config.signal)
      }
      if (!config.signal?.aborted && this.result) this.summary = page
      return { data: { count: page.accounts, results: page.results } }
    }
  }
}
</script>

<style scoped>
.account-match {
  width: 100%;
}
.selected-accounts {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.pattern-error {
  color: var(--el-color-danger);
}
.warning {
  color: var(--el-color-warning);
}
.account-match__row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}
.account-match__row > :first-child {
  flex: 1 1 auto;
  min-width: 0;
}
.account-match__preview {
  flex: 0 0 30px;
  height: 30px;
  padding: 0;
  font-size: 16px;
  border-radius: var(--list-corner-radius, 4px);
}
.preview-summary {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
