<template>
  <el-popover
    :visible="true"
    :virtual-ref="trigger"
    virtual-triggering
    :trigger="[]"
    :trigger-keys="[]"
    :hide-after="0"
    :offset="4"
    :show-arrow="false"
    :persistent="false"
    :placement="batch ? 'right-start' : 'left-start'"
    :fallback-placements="
      batch
        ? ['right-end', 'bottom-start', 'left-start', 'top-start']
        : ['left-end', 'bottom-end', 'right-start', 'top-end']
    "
    width="min(280px, calc(100vw - 24px))"
    popper-class="favorite-folder-picker"
    role="dialog"
    @update:visible="!$event && $emit('close')"
    @after-enter="focusSearch"
  >
    <div
      :aria-label="$t(batch ? 'BatchFavorite' : 'FavoriteAssetDialogTitle')"
      :aria-busy="loading || creating"
      class="favorite-folder-picker__content"
      @click.capture="ignoreLeafIndent"
      @keydown.esc.stop.prevent="closePicker"
      @keydown.up.down="navigatePicker"
    >
      <TreePanel
        ref="favoriteTree"
        fill-height
        :setting="treeSetting"
        :show-header="false"
        @selected="selectFolder"
      >
        <template #toolbar-prepend>
          <button
            type="button"
            :aria-label="$t('Close')"
            class="favorite-folder-picker__close"
            @click="closePicker"
          >
            <el-icon><Close /></el-icon>
          </button>
        </template>
        <template #node-actions="{ data, editing }">
          <TreeRootActions
            v-if="!editing"
            :add-child-label="`${$t('AddChildNode')} · ${treeSetting.getNodeLabel(data)}`"
            :loading="loading || creating"
            @add-child="createChild(data)"
          />
        </template>
        <template #count-footer="{ status }">
          <div class="favorite-folder-picker__footer">
            <TreeCountIndicator v-if="status" :error="status.error" delayed />
          </div>
        </template>
        <template #node-icon="{ data, expanded, leaf }">
          <svg-icon
            v-if="data.meta?.data?.id === savedFolderId"
            icon-class="action-star-filled"
            class="favorite-folder-picker__star"
          />
          <template v-else>
            <TreeFolderIcon :leaf="leaf" :expanded="expanded" />
            <svg-icon icon-class="action-star" class="favorite-folder-picker__star is-preview" />
          </template>
        </template>
      </TreePanel>
    </div>
  </el-popover>
</template>

<script>
import { Close } from '@element-plus/icons-vue'
import {
  createFavoriteFolderPickerDataSource,
  FAVORITE_ROOT_ID
} from '@/components/Apps/GrantedAssets/treeDataSource'
import TreeCountIndicator from '@/components/Tree/TreeCountIndicator.vue'
import TreeFolderIcon from '@/components/Tree/TreeFolderIcon.vue'
import TreePanel from '@/components/Tree/TreePanel/index.vue'
import TreeRootActions from '@/components/Tree/TreeRootActions.vue'
import {
  createXTreeSetting,
  X_TREE_LOAD_MODES,
  X_TREE_SEARCH_PLACEMENTS
} from '@/components/Tree/XTree/config'
import { focusDropdownSearch } from '@/utils/vue/dropdownSearch'

export default {
  name: 'FavoriteFolderDialog',
  components: { Close, TreeCountIndicator, TreeFolderIcon, TreePanel, TreeRootActions },
  props: {
    trigger: { type: HTMLElement, required: true },
    batch: Boolean,
    loading: Boolean,
    onFolderChanged: { type: Function, required: true },
    savedFolderId: { type: String, default: '' }
  },
  emits: ['close', 'select'],
  data() {
    return {
      creating: false,
      lastSelection: null,
      treeSetting: createXTreeSetting({
        dataSource: createFavoriteFolderPickerDataSource(this.$axios, {
          newFolderName: this.$t('FavoriteFolderDefaultName'),
          onMutated: this.onFolderChanged
        }),
        getNodeLabel: (node) =>
          node.id === FAVORITE_ROOT_ID ? this.$t('FavoriteTreeRoot') : node.name,
        getNodeAmountTitle: () => this.$t('TreeAmountTipFavorites'),
        isLeaf: (node) => !node.children?.length,
        beforeNodeSelect: () => !this.loading && !this.creating,
        readOnly: true,
        hasRightMenu: false,
        nodeRowHeight: 32,
        countResource: 'asset',
        showCountToggle: false,
        initialExpandedKeys: [FAVORITE_ROOT_ID],
        loadMode: X_TREE_LOAD_MODES.EAGER,
        selectSyncToRoute: false,
        showSearch: true,
        searchPlacement: X_TREE_SEARCH_PLACEMENTS.HEADER
      })
    }
  },
  watch: {
    savedFolderId() {
      this.$refs.favoriteTree?.reloadVisibleMetrics({ resetNormal: true })
    },
    loading(busy) {
      if (busy) return
      const tree = this.$refs.favoriteTree
      const current = tree?.getSelectedNodes()[0]
      // Restore the previous tree highlight when Core rejects a selection.
      if (current?.meta?.data?.id === this.savedFolderId) this.lastSelection = current
      else if (this.lastSelection) tree?.selectNode(this.lastSelection)
      else tree?.clearSelection()
    }
  },
  mounted() {
    this.table = this.trigger.closest('.el-table')
    this.table?.addEventListener('scroll', this.dismissPicker, true)
  },
  beforeUnmount() {
    this.table?.removeEventListener('scroll', this.dismissPicker, true)
  },
  methods: {
    dismissPicker() {
      this.$emit('close')
    },
    closePicker() {
      this.dismissPicker()
      this.trigger.focus({ preventScroll: true })
    },
    focusSearch() {
      if (this.$refs.favoriteTree?.getTree()?.editingKey) return
      focusDropdownSearch(this.$refs.favoriteTree?.getTree()?.$refs.searchInput)
    },
    async createChild(parent) {
      if (this.loading || this.creating) return
      const tree = this.$refs.favoriteTree.getTree()
      this.creating = true
      try {
        await tree.createTreeNode(parent)
        // Creating and naming a folder must not change the saved destination.
        if (this.lastSelection) tree.selectNode(this.lastSelection)
        else tree.clearSelection()
      } finally {
        this.creating = false
      }
    },
    navigatePicker(event) {
      if (event.target.closest('.x-tree__header-search')) {
        this.$refs.favoriteTree?.getTree()?.handleTreeKeydown(event)
      }
    },
    ignoreLeafIndent(event) {
      // XTree normally selects a leaf when its empty indentation is clicked.
      if (event.target.closest('button, .x-tree__node-select, .x-tree__rename')) return
      const row = event.target.closest('.el-tree-node__content')
      if (row?.querySelector('.el-tree-node__expand-icon.is-leaf')) event.stopPropagation()
    },
    selectFolder(node) {
      const id = node?.meta?.data?.id
      if (id && !this.loading && !this.creating && this.savedFolderId !== id) {
        this.$emit('select', id)
      }
    }
  }
}
</script>

<style lang="scss">
.el-popover.el-popper.favorite-folder-picker {
  --x-tree-toolbar-padding-inline: 8px;
  --x-tree-body-inline-padding: 6px;

  padding: 0;
  overflow: hidden;
  border-radius: var(--dropdown-panel-radius);

  .favorite-folder-picker__content {
    height: min(380px, calc(100dvh - 84px));
  }

  .favorite-folder-picker__close {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: none;
    border-radius: 4px;
    color: var(--el-text-color-regular);
    font-size: 15px;
    background: transparent;
    cursor: pointer;

    &:hover,
    &:focus-visible {
      background: var(--el-fill-color);
    }
  }

  .favorite-folder-picker__star {
    width: var(--x-tree-icon-size, 14px);
    height: var(--x-tree-icon-size, 14px);
    color: var(--el-color-primary);

    &.is-preview {
      display: none;
    }
  }

  // Keep the right inset and the full icon height inside the tree's selection targets.
  .el-tree-node__content {
    --x-tree-row-padding-right: 0px;

    &:has(> .el-tree-node__expand-icon.is-leaf) {
      cursor: default;
    }
  }

  .x-tree__node-toggle {
    height: 100%;
  }

  .x-tree__viewport:not(.is-keyboard)
    .x-tree__node:has(> .x-tree__node-toggle:hover, > .x-tree__node-select:hover),
  .el-tree-node__content.is-keyboard-hover {
    .tree-folder-icon {
      display: none;
    }
    .favorite-folder-picker__star.is-preview {
      display: inline-block;
    }
  }

  .x-tree__body {
    padding-block: 6px;
  }

  .favorite-folder-picker__footer {
    flex: 0 0 var(--tree-tool-size);
    padding-left: var(--x-tree-body-inline-padding);
  }

  .x-tree__body .el-empty {
    padding: 32px 0;
  }
}
</style>
