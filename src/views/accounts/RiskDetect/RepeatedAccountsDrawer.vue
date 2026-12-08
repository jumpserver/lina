<template>
  <el-drawer
    v-model="open"
    :title="$t('RepeatedPassword')"
    size="min(520px, 100%)"
    class="password-peers-drawer"
    append-to-body
    @closed="$emit('close')"
  >
    <template #header="{ titleId }">
      <h2 :id="titleId" class="drawer-heading">
        <el-icon class="risk-symbol" aria-hidden="true"><Key /></el-icon>
        {{ $t('RepeatedPassword') }}
      </h2>
    </template>

    <dl class="source-account">
      <div>
        <dt>{{ $t('CurrentAccount') }}</dt>
        <dd>{{ risk.username }}</dd>
      </div>
      <div>
        <dt>{{ $t('Asset') }}</dt>
        <dd>{{ risk.asset.name }}</dd>
      </div>
    </dl>

    <section class="peers" :aria-label="$t('PasswordPeers.ScanMatches')" :aria-busy="loading">
      <h3 class="peers-heading">
        {{ $t('PasswordPeers.ScanMatches') }}
        <span v-if="!loading && !failed && count" class="peer-count">{{ count }}</span>
      </h3>

      <el-skeleton v-if="loading" :rows="2" animated />
      <div v-else-if="failed" class="state-message" role="alert">
        <el-icon aria-hidden="true"><Warning /></el-icon>
        <p>{{ $t('LoadFailed') }}</p>
        <el-button size="small" @click="load(page)">{{ $t('Retry') }}</el-button>
      </div>
      <table
        v-else-if="rows.length"
        class="peer-table"
        :aria-label="$t('PasswordPeers.ScanMatches')"
      >
        <thead>
          <tr>
            <th scope="col">{{ $t('Account') }}</th>
            <th scope="col">{{ $t('Asset') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, index) in rows" :key="index">
            <td>{{ row.username }}</td>
            <td>{{ row.asset }}</td>
          </tr>
        </tbody>
      </table>
      <div v-else class="state-message" role="status">
        <el-icon aria-hidden="true"><Refresh v-if="requiresRescan" /><View v-else /></el-icon>
        <p>{{ requiresRescan ? $t('PasswordPeers.Rescan') : $t('PasswordPeers.NoneVisible') }}</p>
      </div>

      <el-pagination
        v-if="count > pageSize"
        :current-page="page"
        :page-size="pageSize"
        :total="count"
        :disabled="loading"
        :pager-count="5"
        layout="prev, pager, next"
        @current-change="load"
      />
    </section>
  </el-drawer>
</template>

<script>
export default {
  props: { risk: { type: Object, required: true } },
  emits: ['close'],
  data() {
    return {
      open: true,
      loading: true,
      failed: false,
      requiresRescan: false,
      rows: [],
      page: 1,
      pageSize: 20,
      count: 0
    }
  },
  mounted() {
    this.load(1)
  },
  methods: {
    async load(page) {
      this.loading = true
      this.failed = false
      this.page = page
      try {
        const data = await this.$axios.get(
          `/api/v1/accounts/account-risks/${this.risk.id}/repeated-accounts/`,
          { params: { limit: this.pageSize, offset: (page - 1) * this.pageSize } }
        )
        this.rows = data.results
        this.count = data.count
        this.requiresRescan = data.requires_rescan
      } catch {
        this.failed = true
      } finally {
        this.loading = false
      }
    }
  }
}
</script>

<style scoped>
:global(.password-peers-drawer .el-drawer__header) {
  margin: 0;
  padding: 16px 24px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
:global(.password-peers-drawer .el-drawer__body) {
  padding: 24px;
}
.drawer-heading,
.peers-heading {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  color: var(--el-text-color-primary);
  font-weight: 600;
}
.drawer-heading {
  font-size: 18px;
}
.risk-symbol {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  color: var(--el-color-danger-dark-2);
  background: var(--el-color-danger-light-9);
}
.source-account {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  margin: 0 0 28px;
  padding: 16px;
  border-radius: 8px;
  background: var(--el-fill-color-light);
}
.source-account > div {
  min-width: 0;
}
dt {
  color: var(--el-text-color-regular);
  font-size: 12px;
}
dd {
  margin: 4px 0 0;
  color: var(--el-text-color-primary);
  font-size: 15px;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.peers-heading {
  margin-bottom: 12px;
  font-size: 15px;
}
.peer-count {
  padding: 1px 7px;
  border-radius: 10px;
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-light);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.peer-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
}
th,
td {
  padding: 11px 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  text-align: start;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
th {
  padding-block: 8px;
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-lighter);
  font-size: 12px;
  font-weight: 500;
}
td {
  color: var(--el-text-color-regular);
  font-size: 14px;
}
td:first-child {
  color: var(--el-text-color-primary);
  font-weight: 500;
}
.state-message {
  display: grid;
  justify-items: center;
  gap: 8px;
  padding: 28px 16px;
  border-block: 1px solid var(--el-border-color-lighter);
  text-align: center;
  color: var(--el-text-color-regular);
}
.state-message p {
  margin: 0;
}
.state-message .el-icon {
  font-size: 20px;
  color: var(--el-text-color-secondary);
}
.el-pagination {
  justify-content: flex-end;
  margin-top: 12px;
}
@media (max-width: 480px) {
  :global(.password-peers-drawer .el-drawer__header),
  :global(.password-peers-drawer .el-drawer__body) {
    padding: 16px;
  }
  .source-account {
    gap: 12px;
  }
}
</style>
