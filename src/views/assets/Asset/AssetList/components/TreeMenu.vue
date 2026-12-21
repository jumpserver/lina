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
      :title="nodeInfoDialogSetting.name || $t('NodeInformation')"
      width="520px"
    >
      <template #header="{ titleId }">
        <h2 :id="titleId" class="el-dialog__title node-info-dialog__title">
          <svg-icon icon-class="nav-folder" aria-hidden="true" />
          <span>{{ nodeInfoDialogSetting.name || '—' }}</span>
        </h2>
      </template>
      <dl class="node-info-dialog__details">
        <div
          v-for="item in nodeInfoDialogSetting.items"
          :key="item.key"
          class="node-info-dialog__row"
        >
          <dt>{{ item.label }}</dt>
          <dd :class="{ 'is-code': item.code }">
            <span>{{ item.value === '' ? '—' : (item.value ?? '—') }}</span>
            <CopyButton
              v-if="item.value != null && item.value !== ''"
              :value="item.value"
              :label="item.label"
            />
          </dd>
        </div>
      </dl>
    </Dialog>
  </div>
</template>

<script>
import TreeContextMenuItem from '@/components/Tree/TreeContextMenuItem.vue'
import CopyButton from '@/components/Common/CopyButton/index.vue'
import { runAssetTask } from '@/views/assets/Asset/runAssetTask'
import NodeAssetsUpdateDialog from './NodeAssetsUpdateDialog'
import Dialog from '@/components/Dialog'

export default {
  name: 'TreeMenu',
  components: {
    CopyButton,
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
        name: '',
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
        this.nodeInfoDialogSetting.name = res.name
        this.nodeInfoDialogSetting.items = [
          { key: 'fullName', label: this.$t('FullName'), value: res.full_value },
          { key: 'id', label: 'ID', value: res.id, code: true },
          { key: 'key', label: 'KEY', value: res.key, code: true }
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
  box-shadow: var(--el-box-shadow);

  .el-dialog__body {
    padding: 12px 22px;
  }

  .el-dialog__headerbtn {
    top: 11px;
    transform: none;
  }

  .node-info-dialog__title {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin: 0;
    padding-right: 30px;
    color: var(--el-text-color-primary);
    font-size: 16px;
    line-height: 24px;
    font-weight: 600;
    overflow-wrap: anywhere;

    .svg-icon {
      flex: none;
      margin-top: 3px;
      color: var(--el-color-primary);
      font-size: 18px;
    }
  }

  .node-info-dialog__details {
    margin: 0;
  }

  .node-info-dialog__row {
    display: grid;
    grid-template-columns: 84px minmax(0, 1fr);
    align-items: baseline;
    gap: 12px;
    padding: 7px 0;
    line-height: 20px;
    overflow-wrap: anywhere;

    & + .node-info-dialog__row {
      border-top: 1px solid var(--el-border-color-lighter);
    }

    dt {
      color: var(--el-text-color-secondary);
      font-weight: 400;
    }

    dd {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin: 0;
      gap: 8px;
      color: var(--el-text-color-primary);
    }

    .is-code {
      font:
        12px/20px ui-monospace,
        SFMono-Regular,
        Menlo,
        Monaco,
        Consolas,
        monospace;
    }
  }

  @media (max-width: 540px) {
    .el-dialog__body {
      padding: 8px 22px;
    }

    .node-info-dialog__row {
      grid-template-columns: minmax(0, 1fr);
      gap: 2px;
    }
  }
}
</style>
