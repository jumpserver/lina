<template>
  <AllList tab-name="asset" :show-tree="false">
    <template #table="list">
      <BaseList v-bind="list" :header-actions="headerActions" :table-config="tableConfig" />
    </template>
  </AllList>
</template>

<script>
import AllList from '@/views/assets/Asset/AssetList/AllList.vue'
import BaseList from '@/views/assets/Asset/AssetList/components/BaseList.vue'

export default {
  components: {
    AllList,
    BaseList
  },
  data() {
    return {
      tableConfig: {
        columnsExclude: ['date_verified', 'spec_info']
      },
      headerActions: {
        handleImportClick: ({ selectedRows }) => {
          this.$message.warning({
            message: this.$t('ImportMessage')
          })
        }
      }
    }
  }
}
</script>

<style lang="scss" scoped>
:deep(.ibox) {
  height: 100%;

  .el-card__body {
    height: 100%;
  }
}

:deep(.page, .page.tab-page) {
  .page-heading .el-row--flex {
    flex-wrap: wrap;

    .page-heading-left .el-button {
      display: none;
    }
  }
}
</style>
