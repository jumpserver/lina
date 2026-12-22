<template>
  <div class="account-summary">
    <Title :config="config" />
    <div class="account-total">
      <div>
        <span>{{ $t('TotalAccounts') }}</span>
        <strong>{{ config.total }}</strong>
      </div>
      <span>{{ $t('WeekAdd') }} +{{ config.weekAdd }}</span>
    </div>

    <div class="metrics">
      <button
        v-for="item in summaryItems"
        :key="item.key"
        type="button"
        class="metric"
        :disabled="item.disabled"
        @click="handleClick(item)"
      >
        <span>{{ item.label }}</span>
        <strong>{{ config[item.key] }}</strong>
        <span class="track" aria-hidden="true">
          <span :style="{ width: metricWidth(item.key) }" />
        </span>
      </button>
    </div>
  </div>
</template>

<script>
import Title from '@/components/Dashboard/Title.vue'

export default {
  components: { Title },
  props: {
    config: {
      type: Object,
      default: () => ({})
    }
  },
  data() {
    return {
      summaryItems: [
        {
          label: this.$t('Privileged'),
          key: 'privileged',
          disabled: !this.$hasPerm('accounts.view_account')
        },
        {
          label: this.$t('ResetSecret'),
          key: 'resetSecret',
          disabled: !this.$hasPerm('accounts.view_account')
        },
        {
          label: this.$t('Connectable'),
          key: 'connectable',
          disabled: !this.$hasPerm('accounts.view_account')
        },
        {
          label: this.$t('Active'),
          key: 'is_active',
          disabled: !this.$hasPerm('accounts.view_account')
        }
      ]
    }
  },
  methods: {
    // Each category is a subset of the account total. They can overlap.
    metricWidth(key) {
      const total = Number(this.config.total)
      const count = Number(this.config[key]) || 0
      return total > 0 ? Math.min(100, Math.max(0, (count / total) * 100)) + '%' : '0%'
    },
    handleClick(item) {
      this.$router.push({ name: this.config.route.name, query: { payload: item.key } })
    }
  }
}
</script>

<style lang="scss" scoped>
.account-summary {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 20px;
  color: var(--el-text-color-regular);
  font-size: 13px;
  overflow-wrap: anywhere;

  strong {
    display: block;
    font-size: 24px;
    line-height: 32px;
    color: var(--color-text-primary);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }
}

.account-total {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--panel-border-color);

  strong {
    margin-top: 4px;
    font-size: 32px;
    line-height: 40px;
  }
}

.metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;

  @media (max-width: 560px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.metric {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 0;
  border: 0;
  text-align: left;
  color: inherit;
  background: transparent;

  strong {
    margin-top: auto;
  }

  &:enabled {
    cursor: pointer;

    &:hover strong {
      color: var(--el-color-primary);
    }
  }
}

.track {
  display: block;
  width: 100%;
  height: 5px;
  background: var(--el-fill-color);
  border-radius: 3px;

  > span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--el-color-primary);
  }
}
</style>
