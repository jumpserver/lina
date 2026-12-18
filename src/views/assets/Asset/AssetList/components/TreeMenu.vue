<template>
  <div>
    <TreeContextMenuItem
      id="m_show_node_info"
      icon="help-info"
      :label="$t('ShowNodeInfo')"
      @click="rMenuShowNodeInfo"
    />
    <template v-if="$hasPerm('assets.change_assetnodes')">
      <div class="x-tree-tools__divider" role="separator" />
      <TreeContextMenuItem
        id="m_add_asset_to_node"
        icon="tree-asset-add"
        :label="$t('AddAssetToNode')"
        @click="openAssetDialog('add')"
      />
      <TreeContextMenuItem
        id="m_move_asset_to_node"
        icon="tree-asset-move"
        :label="$t('MoveAssetToNode')"
        @click="openAssetDialog('move')"
      />
      <TreeContextMenuItem
        id="m_remove_asset_from_node"
        icon="tree-asset-remove"
        :label="$t('RemoveAssetFromNode')"
        :disabled="!assets.hasDirect"
        danger
        @click="openAssetDialog('remove')"
      />
    </template>
    <template v-if="canRefreshHardware || canTestConnectivity">
      <div class="x-tree-tools__divider" role="separator" />
      <TreeContextMenuItem
        v-if="canRefreshHardware"
        id="m_update_node_asset_hardware_info"
        icon="nav-server"
        :label="$t('UpdateNodeAssetHardwareInfo')"
        :disabled="!assets.hasAny"
        external
        @click="runNodeTask('refresh')"
      />
      <TreeContextMenuItem
        v-if="canTestConnectivity"
        id="m_test_node_asset_connectivity"
        icon="nav-plug"
        :label="$t('TestNodeAssetConnectivity')"
        :disabled="!assets.hasAny"
        external
        @click="runNodeTask('test')"
      />
    </template>
    <NodeAssetsUpdateDialog
      v-bind="nodeAssetsUpdateDialog"
      v-if="nodeAssetsUpdateDialog.visible"
      :tree="tree"
      v-model:visible="nodeAssetsUpdateDialog.visible"
      @hide-menu="hideMenu"
    />
    <Dialog
      v-model:visible="nodeInfoDialogSetting.dialogVisible"
      align-center
      class="node-info-dialog"
      destroy-on-close
      :show-cancel="false"
      :show-confirm="false"
      :title="$tc('NodeInformation')"
      width="640px"
    >
      <div class="node-info-dialog__details">
        <div
          v-for="item in nodeInfoDialogSetting.items"
          :key="item.key"
          class="node-info-dialog__row"
        >
          <div class="node-info-dialog__label">
            {{ item.label }}
          </div>
          <div
            :class="{ 'is-code': item.code }"
            :title="String(item.value || '-')"
            class="node-info-dialog__value"
          >
            {{ item.value || '-' }}
          </div>
        </div>
      </div>
    </Dialog>
  </div>
</template>

<script>
import TreeContextMenuItem from '@/components/Tree/TreeContextMenuItem.vue'
import { runAssetTask } from '@/views/assets/Asset/runAssetTask'
import NodeAssetsUpdateDialog from './NodeAssetsUpdateDialog'
import Dialog from '@/components/Dialog'

export default {
  name: 'TreeMenu',
  components: {
    TreeContextMenuItem,
    NodeAssetsUpdateDialog,
    Dialog
  },
  props: {
    node: { type: Object, default: null },
    assets: { type: Object, required: true },
    tree: { type: Object, default: null }
  },
  data() {
    return {
      nodeAssetsUpdateDialog: {
        visible: false,
        action: 'add',
        selectNode: null
      },
      nodeInfoDialogSetting: {
        dialogVisible: false,
        items: []
      }
    }
  },
  computed: {
    canRefreshHardware() {
      return this.$hasPerm('assets.refresh_assethardwareinfo')
    },
    canTestConnectivity() {
      return this.$hasPerm('assets.test_assetconnectivity')
    }
  },
  methods: {
    openAssetDialog(action) {
      if (!this.node || (action === 'remove' && !this.assets.hasDirect)) return
      this.nodeAssetsUpdateDialog = { visible: true, action, selectNode: this.node }
    },
    runNodeTask(action) {
      const id = this.node?.meta?.data?.id
      if (!id || !this.assets.hasAny) return
      this.hideMenu()
      return runAssetTask(`/api/v1/assets/nodes/${id}/tasks/`, { action }).catch((error) => {
        this.$message.error(this.$tc('UpdateErrorMsg') + ' ' + error)
      })
    },
    async rMenuShowNodeInfo() {
      const currentNode = this.node
      if (!currentNode) return

      this.hideMenu()
      try {
        const res = await this.$axios.get(`/api/v1/assets/nodes/${currentNode.meta.data.id}/`)
        this.nodeInfoDialogSetting.dialogVisible = true
        this.nodeInfoDialogSetting.items = [
          { key: 'id', label: 'ID', value: res.id, code: true },
          { key: 'key', label: 'KEY', value: res.key, code: true },
          { key: 'name', label: this.$t('Name'), value: res.name },
          { key: 'fullName', label: this.$t('FullName'), value: res.full_value }
        ]
      } catch (error) {
        this.$message.error(this.$tc('ErrorMsg' + ' ' + error))
      }
    },
    hideMenu() {
      this.tree?.hideRMenu()
    }
  }
}
</script>

<style lang="scss">
.node-info-dialog.dialog {
  border-radius: 8px;

  .el-dialog__body {
    padding: 24px !important;
  }

  .node-info-dialog__details {
    overflow: hidden;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
  }

  .node-info-dialog__row {
    display: grid;
    grid-template-columns: 112px minmax(0, 1fr);
    min-height: 50px;
    border-bottom: 1px solid var(--el-border-color-lighter);

    &:last-child {
      border-bottom: 0;
    }
  }

  .node-info-dialog__label,
  .node-info-dialog__value {
    display: flex;
    align-items: center;
    box-sizing: border-box;
    padding: 12px 16px;
  }

  .node-info-dialog__label {
    color: var(--el-text-color-secondary);
    font-weight: 500;
    background: var(--el-fill-color-lighter);
    border-right: 1px solid var(--el-border-color-lighter);
  }

  .node-info-dialog__value {
    min-width: 0;
    color: var(--el-text-color-primary);
    line-height: 22px;
    overflow-wrap: anywhere;

    &.is-code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 12px;
    }
  }
}

@media (max-width: 600px) {
  .node-info-dialog.dialog {
    .el-dialog__body {
      padding: 18px !important;
    }

    .node-info-dialog__row {
      display: block;
    }

    .node-info-dialog__label {
      padding: 9px 12px;
      border-right: 0;
      border-bottom: 1px solid var(--el-border-color-lighter);
    }

    .node-info-dialog__value {
      min-height: 42px;
      padding: 10px 12px;
    }
  }
}
</style>
