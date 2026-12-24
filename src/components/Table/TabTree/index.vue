<template>
  <div
    :class="{
      'is-domain-tree': isDomainTree,
      'is-fill-height': treePanelFillHeight,
      'is-x-tree': isModernTree
    }"
    class="tree-tab"
  >
    <transition appear mode="out-in" name="fade-transform" @after-enter="handleActiveTreeReady">
      <slot>
        <keep-alive v-if="flag">
          <TreePanel
            :key="componentKey"
            ref="AutoDataZTree"
            :component="activeTreeComponent"
            :fill-height="treePanelFillHeight"
            :header-actions="isModernTree"
            :setting="panelSetting"
            :show-header="tabIndices.length > 0"
            @tree-init-finish="$emit('tree-init-finish', $event)"
            @url-change="handleUrlChange"
            v-on="forwardedTreeEventListeners"
          >
            <template #header>
              <el-dropdown
                v-bind="treeDropdownProps"
                :disabled="!hasMultipleTreeViews"
                placement="bottom-start"
                popper-class="x-tree-tools-popper tree-view-popper"
                :teleported="viewMenuTeleported"
                @command="handleTreeViewChange"
                @visible-change="treeViewDropdownVisible = $event"
              >
                <button
                  :class="{
                    'is-open': treeViewDropdownVisible,
                    'is-static': !hasMultipleTreeViews
                  }"
                  v-button-tooltip="!treeViewDropdownVisible && activeTreeItem?.title"
                  class="tree-view-selector"
                  :disabled="!hasMultipleTreeViews"
                  type="button"
                >
                  <Icon
                    v-if="activeTreeItem?.icon"
                    :icon="activeTreeItem.icon"
                    aria-hidden="true"
                    class="tree-view-selector__icon"
                  />
                  <span class="tree-view-selector__label">{{ activeTreeItem?.title }}</span>
                  <span
                    v-if="hasMultipleTreeViews"
                    class="tree-view-selector__arrow"
                    aria-hidden="true"
                  />
                </button>
                <template #dropdown>
                  <el-dropdown-menu v-bind="treeMenuProps" class="tree-view-menu">
                    <el-dropdown-item
                      v-for="item in tabIndices"
                      :key="item.name"
                      :class="{ 'is-active': item.name === iActiveMenu }"
                      :aria-current="item.name === iActiveMenu"
                      :command="item.name"
                      :disabled="item.disabled"
                    >
                      <svg-icon class="x-tree-tools__check" icon-class="tree-check" />
                      <Icon
                        v-if="item.icon"
                        :icon="item.icon"
                        aria-hidden="true"
                        class="x-tree-tools__icon"
                      />
                      <span class="tree-view-menu__label">{{ item.title }}</span>
                      <slot :tab="item.name" name="badge" />
                    </el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
            </template>
            <template v-if="$slots['tools-menu']" #tools-menu="slotProps">
              <slot name="tools-menu" v-bind="slotProps" />
            </template>
            <template v-if="$slots['node-icon']" #node-icon="slotProps">
              <slot name="node-icon" v-bind="slotProps" />
            </template>
            <template
              v-else-if="activeTreeSetting.listTreeView === 'labels'"
              #node-icon="{ data, expanded, leaf }"
            >
              <TreeFolderIcon
                v-if="data.meta.type === 'label_root'"
                :expanded="expanded"
                :leaf="leaf"
              />
              <span
                v-else-if="data.meta.type === 'label_value'"
                :style="{ backgroundColor: data.meta.data.color }"
                class="tree-label-color"
                aria-hidden="true"
              />
              <svg-icon
                v-else
                class="x-tree__node-icon tree-label-icon"
                :icon-class="data.meta.type === 'label_untagged' ? 'tree-untagged' : 'nav-tag'"
              />
            </template>
            <template
              v-else-if="activeTreeSetting.assetIconMode === 'type'"
              #node-icon="{ data, node }"
            >
              <AssetTypeIcon
                :data="data"
                :parent-type="node.parent?.data?.meta?._type"
                :platform="
                  data.meta?.type === 'platform' ? platformsById.get(String(data.id)) : undefined
                "
              />
            </template>
            <template v-if="$slots['node-actions']" #node-actions="slotProps">
              <slot name="node-actions" v-bind="slotProps" />
            </template>
            <template #rMenu="slotProps">
              <div>
                <slot name="rMenu" v-bind="slotProps" />
              </div>
            </template>
          </TreePanel>
        </keep-alive>
      </slot>
    </transition>
  </div>
</template>

<script>
import AssetTypeIcon from '@/components/Tree/AssetTypeIcon.vue'
import AutoDataZTree from '@/components/Tree/AutoDataZTree/index.vue'
import { getTreeCountPreferenceKey } from '@/components/Tree/countPreference'
import { treeDropdownProps, treeMenuProps } from '@/components/Tree/dropdown'
import NodeAssetTree from '@/components/Tree/NodeAssetTree/index.vue'
import TreeFolderIcon from '@/components/Tree/TreeFolderIcon.vue'
import TreePanel from '@/components/Tree/TreePanel/index.vue'
import UserTree from '@/components/Tree/UserTree/index.vue'
import XTree from '@/components/Tree/XTree/index.vue'
import Icon from '@/components/Widgets/Icon/index.vue'

const ACTIVE_TREE_TAB_KEY = 'activeTreeTab'
const TREE_COMPONENTS = Object.freeze({ AutoDataZTree, NodeAssetTree, UserTree, XTree })
const FORWARDED_TREE_EVENTS = Object.freeze([
  'children-truncated',
  'metric-change',
  'permission-scope-change',
  'search-state-change',
  'select',
  'selected',
  'selection-clear',
  'sort-change'
])

export default {
  name: 'TabTree',
  components: { AssetTypeIcon, Icon, TreeFolderIcon, TreePanel },
  emits: [
    'active-tree-ready',
    'children-truncated',
    'metric-change',
    'permission-scope-change',
    'search-state-change',
    'select',
    'selected',
    'selection-clear',
    'sort-change',
    'tab-click',
    'tree-init-finish',
    'update:activeMenu',
    'urlChange'
  ],
  props: {
    submenu: {
      type: Array,
      default: () => []
    },
    activeMenu: {
      type: String,
      required: true
    },
    fillHeight: {
      type: Boolean,
      default: false
    },
    treeComponent: {
      type: String,
      default: 'XTree'
    },
    viewMenuTeleported: {
      type: Boolean,
      default: true
    },
    rememberActiveMenu: {
      type: Boolean,
      default: true
    }
  },
  data() {
    return {
      treeDropdownProps,
      treeMenuProps,
      flag: false,
      componentKey: 1,
      activeTreeName: '',
      activeTreeSetting: {},
      treeRevisions: {},
      treeViewDropdownVisible: false
    }
  },
  computed: {
    platformsById() {
      const platforms = this.$store.state.assets?.platforms || []
      return new Map(platforms.map((platform) => [String(platform.id), platform]))
    },
    iActiveMenu: {
      get() {
        return this.activeMenu
      },
      set(item) {
        this.$emit('update:activeMenu', item)
      }
    },
    tabIndices() {
      return this.submenu.filter((item) => {
        const hidden = typeof item.hidden === 'function' ? item.hidden() : item.hidden
        return !hidden
      })
    },
    activeTreeItem() {
      return this.tabIndices.find((item) => item.name === this.iActiveMenu) || this.tabIndices[0]
    },
    hasMultipleTreeViews() {
      return this.tabIndices.length > 1
    },
    activeTreeComponentName() {
      return this.activeTreeItem?.treeComponent || this.treeComponent
    },
    activeTreeComponent() {
      return TREE_COMPONENTS[this.activeTreeComponentName] || this.activeTreeComponentName
    },
    isModernTree() {
      return ['XTree', 'NodeAssetTree', 'UserTree'].includes(this.activeTreeComponentName)
    },
    isDomainTree() {
      return ['NodeAssetTree', 'UserTree'].includes(this.activeTreeComponentName)
    },
    panelSetting() {
      const setting = this.activeTreeSetting
      const scope = setting.searchPreferenceScope || 'list'
      const panel = {
        ...setting,
        countPreferenceKey: getTreeCountPreferenceKey(
          this,
          `${setting.settingsCacheKey || scope}.${this.activeTreeName}`
        )
      }
      const user = this.$store.getters.currentUser?.id || 'anonymous'
      const page = this.$route.name || this.$route.path
      const key = `${user}.${page}.${scope}.${this.activeTreeName}`
      if (setting.showSearch !== false && !setting.searchPreferenceKey) {
        panel.searchPreferenceKey = `jms.tree.search.${key}`
      }
      if (this.activeTreeComponentName === 'NodeAssetTree' && setting.showAssets !== false) {
        panel.assetAddressPreferenceKey = `jms.tree.asset-address.${key}`
      }
      if (setting.showDragHandle) {
        panel.dragHandlePreferenceKey = `jms.tree.drag-handle.${key}`
        panel.moveConfirmationPreferenceKey = `jms.tree.move-confirmation.${key}`
      }
      if (setting.showMenuButton) {
        panel.menuButtonPreferenceKey = `jms.tree.menu-button.${key}`
      }
      return panel
    },
    treePanelFillHeight() {
      return this.fillHeight || (this.isModernTree && this.activeTreeSetting.fillHeight !== false)
    },
    forwardedTreeEventListeners() {
      // Vue component events do not bubble through dynamic component wrappers.
      // Forward only the public tree contract; callbacks remain owned by the
      // child setting and are not invoked again here.
      return Object.fromEntries(
        FORWARDED_TREE_EVENTS.map((event) => [event, (...args) => this.$emit(event, ...args)])
      )
    }
  },
  watch: {
    activeMenu(val) {
      this.changeTreeSetting(val)
    }
  },
  async mounted() {
    const activeMenu = await this.getPropActiveTab()
    if (activeMenu !== this.activeMenu) {
      this.$emit('update:activeMenu', activeMenu)
    }
    this.changeTreeSetting(activeMenu)
  },
  methods: {
    getTree() {
      const tree = this.$refs.AutoDataZTree
      return tree?.getTree?.() || tree
    },
    refreshTreeView(treeName) {
      if (treeName === this.activeTreeName) {
        return this.$refs.AutoDataZTree?.refresh?.()
      }
      this.treeRevisions = {
        ...this.treeRevisions,
        [treeName]: (this.treeRevisions[treeName] || 0) + 1
      }
    },
    handleActiveTreeReady() {
      this.$nextTick(() => {
        const tree = this.getTree()
        if (!tree) {
          return
        }
        this.$emit('active-tree-ready', {
          item: this.activeTreeItem,
          name: this.iActiveMenu,
          tree
        })
      })
    },
    hideRMenu() {
      return this.$refs.AutoDataZTree?.hideRMenu?.()
    },
    getSelectedNodes: function () {
      return this.$refs.AutoDataZTree?.getSelectedNodes?.() || []
    },
    getNodes: function () {
      return this.$refs.AutoDataZTree?.getNodes?.() || []
    },
    getAllNodes: function () {
      const tree = this.$refs.AutoDataZTree
      return tree?.getAllNodes?.() || tree?.getNodes?.() || []
    },
    getExpandedKeys() {
      return this.$refs.AutoDataZTree?.getExpandedKeys?.() || []
    },
    getNodePath(id) {
      return this.$refs.AutoDataZTree?.getNodePath?.(id) || []
    },
    setExpandedKeys(keys) {
      return this.$refs.AutoDataZTree?.setExpandedKeys?.(keys)
    },
    expandAll() {
      return this.$refs.AutoDataZTree?.expandAll?.()
    },
    collapseAll() {
      return this.$refs.AutoDataZTree?.collapseAll?.()
    },
    expandToNode(id) {
      return this.$refs.AutoDataZTree?.expandToNode?.(id)
    },
    getTreeSnapshot: function () {
      return this.$refs.AutoDataZTree?.getTreeSnapshot?.()
    },
    selectNode: function (node) {
      return this.$refs.AutoDataZTree?.selectNode?.(node)
    },
    clearSelection() {
      return this.$refs.AutoDataZTree?.clearSelection?.()
    },
    restoreAllNodes() {
      return this.$refs.AutoDataZTree?.restoreAllNodes?.()
    },
    showOnlyNodes(nodeIds, options) {
      return this.$refs.AutoDataZTree?.showOnlyNodes?.(nodeIds, options)
    },
    refreshAssetRelationAmounts(nodeIds) {
      return this.$refs.AutoDataZTree?.refreshAssetRelationAmounts?.(nodeIds)
    },
    reloadVisibleMetrics(options) {
      return this.$refs.AutoDataZTree?.reloadVisibleMetrics?.(options)
    },
    invalidateNormalMetrics() {
      return this.$refs.AutoDataZTree?.invalidateNormalMetrics?.()
    },
    setNodeMetric(id, amount) {
      return this.$refs.AutoDataZTree?.setNodeMetric?.(id, amount)
    },
    setPermissionScope(scope) {
      return this.$refs.AutoDataZTree?.setPermissionScope?.(scope)
    },
    handleUrlChange(url) {
      this.$emit('urlChange', url)
    },
    handleTreeViewChange(treeName) {
      const tree = this.tabIndices.find((item) => item.name === treeName)
      if (!tree || tree.disabled || tree.name === this.iActiveMenu) {
        return
      }
      this.iActiveMenu = tree.name
      this.handleTabClick(tree)
    },
    handleTabClick(tab) {
      this.$emit('tab-click', tab)
      if (!this.rememberActiveMenu) {
        return
      }
      this.$cookie.set(ACTIVE_TREE_TAB_KEY, tab.name, 1)

      if (this.$route?.query?.[ACTIVE_TREE_TAB_KEY]) {
        this.$router.push({
          query: {
            ...this.$route.query,
            [ACTIVE_TREE_TAB_KEY]: ''
          }
        })
      }
    },
    changeTreeSetting(tabName) {
      const tab = this.submenu.find((item) => item.name === tabName)
      if (!tab) {
        return
      }
      if (
        this.flag &&
        this.activeTreeName === tabName &&
        this.activeTreeSetting === tab.treeSetting
      ) {
        return
      }

      this.activeTreeName = tabName
      this.activeTreeSetting = tab.treeSetting
      // Keep the key stable for each tab so keep-alive can restore the same
      // tree instance, including its data, expanded nodes and search state.
      this.componentKey = `${this.$route.name || 'tree'}_${tabName}_${this.treeRevisions[tabName] || 0}`
      this.flag = true
    },
    getPropActiveTab() {
      const preActiveTabs = this.rememberActiveMenu
        ? [
            this.tabIndices.find((tab) => tab.treeSetting?.initialNode)?.name,
            this.$route.query[ACTIVE_TREE_TAB_KEY],
            this.tabIndices.find((tab) => tab.treeSetting?.initialLabel)?.name,
            this.$cookie.get(ACTIVE_TREE_TAB_KEY),
            this.activeMenu
          ]
        : [this.activeMenu]

      for (const preTab of preActiveTabs) {
        const currentTab = typeof preTab === 'object' ? preTab?.name : preTab
        for (const tabName of this.tabIndices) {
          const currentTabName = tabName?.name || ''
          if (currentTab?.toLowerCase() === currentTabName?.toLowerCase()) {
            return currentTabName
          }
        }
      }

      return this.tabIndices[0]?.name || this.activeMenu || ''
    }
  }
}
</script>

<style lang="scss" scoped>
@use '@/components/Tree/XTree/toolbar' as treeToolbar;

.tree-label-icon {
  width: var(--x-tree-icon-size, 14px);
  height: var(--x-tree-icon-size, 14px);
  color: var(--el-color-primary);
}

.tree-label-color {
  flex: none;
  width: 12px;
  height: 12px;
  border-radius: 3px;
  background-color: var(--el-text-color-placeholder);
}

.tree-tab {
  position: relative;
}

.tree-tab.is-fill-height {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;

  > .tree-panel {
    flex: 1 1 auto;
    min-height: 0;
  }
}

.tree-tab.is-domain-tree {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;

  > .tree-panel {
    flex: none;
  }

  > .tree-panel.is-fill-height {
    flex: 1 1 auto;
    min-height: 0;
  }
}

.tree-view-selector {
  @include treeToolbar.title;
  max-width: 100%;
  border: 0;
  border-radius: var(--list-corner-radius, 4px);
  background: transparent;
  cursor: pointer;
  transition: background-color 0.15s;

  &:not(.is-static):hover,
  &.is-open {
    background: var(--tree-hover-bg);
  }

  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: -2px;
  }

  &.is-static {
    cursor: default;
  }
}

.tree-view-selector__label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tree-view-selector__icon {
  @include treeToolbar.title-icon;
}

.tree-view-selector__arrow {
  flex: none;
  width: 0;
  height: 0;
  margin: 1px 0 0 4px;
  border-inline: 3px solid transparent;
  border-top: 4px solid var(--tree-muted-color);
}

.tree-view-menu__label {
  flex: 1;
  min-width: 0;
}

:deep(.data-z-tree),
:deep(.ztree) {
  padding: 0;
}
</style>
