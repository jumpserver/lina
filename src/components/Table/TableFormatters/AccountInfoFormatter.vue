<template>
  <el-popover :title="title" placement="left" trigger="click" width="300" @show="getAsyncItems">
    <div v-if="!loading" class="detail-content">
      <div v-if="accountData.length === 0" class="empty-item">
        <span>{{ $t('NoAccountFound') }}</span>
      </div>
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
  name: 'SwitchFormatter',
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
  methods: {
    getDisplay(account) {
      const { username, name } = account
      if (username.startsWith('@')) {
        return name
      } else if (name === username) {
        return username
      } else {
        return `${name}(${username})`
      }
    },
    async getAsyncItems() {
      this.loading = true
      const userId = this.$route.params.id || 'self'
      const url = `/api/v1/perms/users/${userId}/assets/${this.row.id}/`
      this.$axios
        .get(url)
        .then((res) => {
          this.accountData = res?.permed_accounts || []
        })
        .finally(() => {
          this.loading = false
        })
    }
  }
}
</script>

<style lang="scss" scoped>
.detail-content {
  max-height: 150px;
  overflow-y: auto;
  min-width: 300px;
}

.detail-item {
  border-bottom: 1px solid var(--el-border-color-lighter, #ebeef5);
  padding: 5px 0;
  margin-bottom: 0;

  &:hover {
    background-color: var(--el-fill-color-light, #f5f7fa);
  }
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
