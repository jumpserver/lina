<template>
  <el-popover
    :title="title"
    placement="left"
    trigger="click"
    :persistent="false"
    popper-class="account-info-popover"
    :width="300"
    @before-enter="getAsyncItems"
    @before-leave="cancelRequest"
  >
    <div v-if="loading" class="account-status" role="status" :aria-label="$t('Loading')">
      <el-icon class="is-loading"><Loading /></el-icon>
    </div>
    <div v-else-if="!accountData.length" class="account-status">{{ $t('NoAccountFound') }}</div>
    <div v-else class="detail-content">
      <div v-for="account of accountData" :key="account.id" class="detail-item">
        <span>{{ getDisplay(account) }}</span>
      </div>
    </div>
    <template #reference>
      <el-link class="account-link" underline="never">
        <span>{{ $t('View') }}</span>
        <el-icon><ArrowDown /></el-icon>
      </el-link>
    </template>
  </el-popover>
</template>

<script>
import BaseFormatter from './base.vue'

export default {
  name: 'AccountInfoFormatter',
  extends: BaseFormatter,
  data() {
    return {
      formatterArgs: Object.assign(this.formatterArgsDefault, this.col.formatterArgs),
      value: this.cellValue,
      accountData: [],
      loading: false
    }
  },
  computed: {
    title() {
      return this.formatterArgs.title || this.col.label
    }
  },
  beforeUnmount() {
    this.cancelRequest()
  },
  methods: {
    cancelRequest() {
      this.accountRequest?.abort()
    },
    getDisplay(account) {
      const { username, name } = account
      if (username.startsWith('@')) {
        return name
      } else if (name === username) {
        return username
      } else {
        return `${name} (${username})`
      }
    },
    async getAsyncItems() {
      this.cancelRequest()
      const controller = new AbortController()
      this.accountRequest = controller
      this.loading = true
      this.accountData = []
      const userId = this.$route.params.id || 'self'
      const url = `/api/v1/perms/users/${userId}/assets/${this.row.id}/`
      try {
        const res = await this.$axios.get(url, { signal: controller.signal })
        if (!controller.signal.aborted) this.accountData = res?.permed_accounts || []
      } catch (error) {
        if (!controller.signal.aborted && !error.response) {
          this.$message.error(this.$t('LoadFailed'))
        }
      } finally {
        if (this.accountRequest === controller) {
          this.accountRequest = null
          this.loading = false
        }
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.detail-content {
  display: grid;
  gap: 8px;
  max-height: 150px;
  overflow-y: auto;
  overflow-wrap: anywhere;
  line-height: 20px;
}

.account-status {
  color: var(--el-text-color-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 20px;
}

.account-link {
  --el-link-hover-text-color: var(--color-link);
  --el-link-text-color: var(--color-link);

  vertical-align: middle;

  :deep(.el-link__inner) {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
}
</style>

<style>
.account-info-popover .el-popover__title {
  margin-bottom: 8px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  font-size: 14px;
  font-weight: 500;
  line-height: 20px;
}
</style>
