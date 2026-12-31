<template>
  <Dialog
    :title="$t('ConfirmRunningAssets')"
    :visible="visible"
    :show-buttons="!isRunning"
    width="1200px"
    @update:visible="$emit('update:visible', $event)"
    @confirm="onConfirm"
    @cancel="$emit('update:visible', false)"
  >
    <el-alert v-if="changes" :closable="false" type="warning" show-icon>
      <div v-if="changes.added || changes.removed">
        {{ $t('NewCount') }} {{ changes.added }} / {{ $t('Remove') }} {{ changes.removed }}
      </div>
      <div v-if="changes.changed">
        {{ $t('OpsJobConsole.AccountsChanged', { count: changes.changed }) }}
      </div>
    </el-alert>
    <div class="confirm-run-assets-dialog">
      <div v-for="type in ['runnable', 'error']" :key="type">
        <div class="asset-group">
          <div class="group-title">
            {{ type === 'runnable' ? $t('RunnableAssets') : $t('NonRunnableAssets') }}
          </div>
          <el-checkbox
            v-if="type === 'runnable'"
            :disabled="isRunning"
            :indeterminate="selected.size > 0 && !checkAll"
            :model-value="checkAll"
            style="padding-bottom: 5px"
            @change="selectAll"
          >
            {{ $t('All') }}
          </el-checkbox>
        </div>
        <div :key="pages[type]" class="group-assets">
          <template v-for="asset in pageRows(type)" :key="asset.id">
            <el-checkbox
              v-if="type === 'runnable'"
              class="asset-item"
              :disabled="isRunning || (asset.required && selected.has(asset.id))"
              :model-value="selected.has(asset.id)"
              @change="$event ? selected.add(asset.id) : selected.delete(asset.id)"
            >
              <strong v-if="asset.required">{{ $t('OpsInventory.RequiredAsset') }} · </strong>
              {{ asset.name }}<code v-if="asset.account"> · {{ asset.account }} </code
              ><span v-if="asset.ip">({{ asset.ip }})</span>
            </el-checkbox>
            <div v-else class="asset-item">
              <span><i class="fa fa-times-circle icon" />{{ asset.name }}</span>
              <span class="asset-status">{{ asset.error }}</span>
            </div>
          </template>
        </div>
        <el-pagination
          v-if="assets[type].length > pageSize"
          v-model:current-page="pages[type]"
          :page-size="pageSize"
          :total="assets[type].length"
          layout="prev, pager, next"
          size="small"
        />
      </div>
    </div>
    <div>{{ selected.size }}{{ $t('AssetsSelected') }}</div>
  </Dialog>
</template>

<script>
import Dialog from '@/components/Dialog'

export default {
  name: 'ConfirmRunAssetsDialog',
  components: { Dialog },
  props: {
    visible: Boolean,
    assets: { type: Object, required: true },
    initialSelection: Array,
    changes: Object,
    isRunning: Boolean
  },
  emits: ['update:visible', 'submit'],
  data() {
    return {
      selected: new Set(),
      pageSize: 100,
      pages: { runnable: 1, error: 1 }
    }
  },
  computed: {
    activeAssets() {
      return this.visible ? this.assets : null
    },
    checkAll() {
      return this.selected.size > 0 && this.selected.size === this.assets.runnable.length
    }
  },
  watch: {
    activeAssets: {
      immediate: true,
      handler(assets) {
        if (!assets) return
        this.pages = { runnable: 1, error: 1 }
        this.selected = new Set(this.initialSelection ?? assets.runnable.map((asset) => asset.id))
      }
    }
  },
  methods: {
    pageRows(type) {
      const start = (this.pages[type] - 1) * this.pageSize
      return this.assets[type].slice(start, start + this.pageSize)
    },
    selectAll(checked) {
      this.selected = new Set(
        this.assets.runnable
          .filter((asset) => checked || (asset.required && this.selected.has(asset.id)))
          .map((asset) => asset.id)
      )
    },
    onConfirm() {
      if (this.assets.runnable.some((asset) => asset.required && !this.selected.has(asset.id))) {
        this.$message.error(this.$t('OpsInventory.ConfirmRequired'))
        return
      }
      this.$emit('submit', [...this.selected])
      this.$emit('update:visible', false)
    }
  }
}
</script>

<style scoped lang="scss">
.confirm-run-assets-dialog {
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-column-gap: 10px;

  .group-title {
    font-weight: bold;
    margin-bottom: 8px;
    font-size: 15px;
    color: var(--color-text-primary);
    background: var(--el-fill-color-light);
    padding: 10px;
  }

  .group-assets {
    :deep(.el-checkbox__label) {
      display: inline-block;
      padding-left: 10px;
      line-height: 19px;
      font-size: 13px;
      width: 100%;
    }

    max-height: 300px;
    overflow-y: auto;
    scrollbar-width: none;
    display: grid;
    grid-template-columns: 1fr;
    grid-row-gap: 5px;
    justify-items: start;

    .asset-item {
      display: flex;
      justify-content: space-between;
      width: 100%;
      border-bottom: 1px solid var(--panel-border-color, var(--el-border-color-lighter));

      .icon {
        color: var(--color-danger);
        padding-right: 3px;
      }

      .asset-status {
        padding-right: 10px;
        color: var(--color-danger);
      }
    }
  }

  .group-assets::-webkit-scrollbar {
    display: none;
  }
}
</style>
