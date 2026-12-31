<template>
  <div class="result-panel">
    <el-table :data="tableData" :show-header="false" size="small">
      <el-table-column prop="key" width="120" />
      <el-table-column prop="value">
        <template #default="scope">
          <el-link underline="never"> {{ scope.row.value }}</el-link>
        </template>
      </el-table-column>
    </el-table>
    <div class="result-panel__actions">
      <el-button size="small" type="primary" @click="handleClick">{{
        $t('CloudAccountDetail')
      }}</el-button>
      <el-button size="small" @click="handleClose">{{ $t('Close') }}</el-button>
    </div>
  </div>
</template>

<script>
export default {
  name: 'ResultPanel',
  components: {},
  props: {
    object: {
      type: Object,
      default: () => {}
    }
  },
  data() {
    return {
      tableData: [
        { key: this.$t('Name'), value: this.object.name },
        { key: this.$t('Platform'), value: this.object.provider.value },
        { key: this.$t('Region'), value: this.object.task.regions.length },
        {
          key: this.$t('Strategy'),
          value: this.object.task.strategy.map((s) => s['name']).join(', ') || this.$t('Empty')
        },
        {
          key: this.$t('AssetPrimaryAddress'),
          value: this.object.task.sync_ip_type === 1 ? this.$t('PublicIP') : this.$t('PrivateIP')
        },
        {
          key: this.$t('Timer'),
          value: this.object.task.is_periodic ? this.$t('Yes') : this.$t('No')
        }
      ]
    }
  },
  methods: {
    handleClick() {
      this.$router.push({ name: 'CloudAccountDetail', params: { id: this.object.id } })
      this.handleClose()
    },
    handleClose() {
      this.$emit('update:visible', false)
    }
  }
}
</script>

<style lang="scss" scoped>
.result-panel {
  padding: 10px;

  :deep(.el-table) {
    font-size: 13px;
  }

  :deep(.el-link) {
    font-size: 13px;
  }

  &__actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 20px;
  }
}

:deep(.el-alert__content) {
  width: 100%;
}

:deep(.el-divider__text) {
  background-color: transparent;
  font-size: 18px;
  font-weight: 400;
  left: 0;
  padding: 0;
}

.el-card.active {
  color: var(--color-primary);
  border: 1px solid;
}

.value {
  color: var(--color-primary);
  font-weight: bold;
}
</style>
