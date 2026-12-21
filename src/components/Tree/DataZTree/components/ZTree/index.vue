<template>
  <TreePanel
    :show-header="false"
    :class="{ 'is-search-visible': treeSetting.showSearch && searchVisible }"
    class="z-tree"
  >
    <TreeToolbar
      :show-search="treeSetting.showSearch"
      :search-visible="searchVisible"
      @toggle-search="toggleSearch"
      @focus-search="$refs.searchInput?.focus()"
    >
      <template #header>
        <span class="z-tree__title" :title="treeSetting.customTreeHeaderName">
          <el-icon v-if="treeSetting.treeIcon"><component :is="treeSetting.treeIcon" /></el-icon>
          <span>{{ treeSetting.customTreeHeaderName }}</span>
        </span>
      </template>
      <template #prepend>
        <Teleport
          v-if="treeSetting.actionsInHeader || actionRow"
          :to="actionRow"
          :disabled="treeSetting.actionsInHeader"
        >
          <TreeRootActions
            :has-branches="treeSetting.showCollapse && hasRootBranch"
            :expanded="hasExpandedRoot"
            :show-refresh="treeSetting.showRefresh"
            :loading="loading"
            @command="handleToolCommand"
          />
        </Teleport>
        <slot name="toolbar-prepend" />
      </template>
      <template #panel-search>
        <el-input
          ref="searchInput"
          aria-keyshortcuts="T"
          v-model="treeSearchValue"
          clearable
          :placeholder="$t('Search')"
          :aria-label="$t('TreeActionSearch')"
          prefix-icon="Search"
          class="z-tree__search"
          @input="treeSearchHandle"
          @keydown.esc.stop.prevent="toggleSearch"
        />
      </template>
    </TreeToolbar>
    <div
      v-loading="loading"
      :class="{ 'is-scrolled': treeScrolled }"
      class="z-tree__body compact-loading"
    >
      <ul
        v-bind="labelScroll"
        :id="iZTreeID"
        ref="tree"
        class="ztree"
        @scroll.passive="treeScrolled = $event.target.scrollTop > 0"
      />
    </div>
    <Teleport v-if="treeSetting.showMenu" to="body">
      <div :id="iRMenuID" ref="menu" class="rMenu">
        <ul class="x-tree-tools-popper el-popper" role="menu">
          <slot name="rMenu" />
        </ul>
      </div>
    </Teleport>
  </TreePanel>
</template>

<script>
import $ from '@/utils/jquery-vendor.js'
import '@ztree/ztree_v3/js/jquery.ztree.all.min.js'
import '@ztree/ztree_v3/js/jquery.ztree.exhide.min.js'
import '@/styles/ztree.css'
import '@/styles/ztree_icon.scss'
import TreePanel from '@/components/Tree/TreePanel/index.vue'
import TreeRootActions from '@/components/Tree/TreeRootActions.vue'
import TreeToolbar from '@/components/Tree/TreeToolbar.vue'
import { useTreeLabelScroll } from '@/components/Tree/labelScroll'
import { useTreeSearchVisibility } from '@/components/Tree/searchPreference'
import axiosRetry from 'axios-retry'
import { debounce } from 'lodash-es'

function createDomId(prefix) {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`
}

export default {
  name: 'ZTree',
  components: { TreePanel, TreeRootActions, TreeToolbar },
  props: {
    setting: { type: Object, default: () => ({}) }
  },
  emits: ['tree-init-finish'],
  setup({ setting }) {
    return {
      labelScroll: useTreeLabelScroll('.ztree li', ':scope > a .node_name', {
        tapTarget: '.ztree li > a',
        selectedRow: ':has(> a.curSelectedNode)'
      }),
      ...useTreeSearchVisibility(setting)
    }
  },
  data() {
    return {
      iZTreeID: createDomId('zTree'),
      iRMenuID: createDomId('rMenu'),
      zTree: null,
      rMenu: null,
      actionRow: null,
      hasRootBranch: false,
      hasExpandedRoot: false,
      loading: false,
      treeScrolled: false,
      treeSearchValue: '',
      treeSearchHandle: debounce(this.applySearch, 300)
    }
  },
  computed: {
    treeSetting() {
      return this.setting
    }
  },
  mounted() {
    if (this.treeSetting.showCollapse || this.treeSetting.showRefresh) {
      this.rootObserver = new MutationObserver(this.syncRootActions)
      this.rootObserver.observe(this.$refs.tree, { childList: true })
    }
    this.initTree()
  },
  beforeUnmount() {
    this.rootObserver?.disconnect()
    this.treeSearchHandle.cancel()
    $.fn.zTree.destroy(this.iZTreeID)
  },
  methods: {
    syncRootActions(records) {
      // zTree can expand a branch without firing callbacks. Observe only the
      // root rows and their switches, including replacements on refresh.
      const tree = this.$refs.tree
      const roots = Array.from(tree.children)
      if (records.some((record) => record.type === 'childList')) {
        this.rootObserver.disconnect()
        this.rootObserver.observe(tree, { childList: true })
        for (const row of roots) {
          this.rootObserver.observe(row, { attributeFilter: ['style'] })
          const toggle = row.querySelector(':scope > .switch')
          if (toggle) this.rootObserver.observe(toggle, { attributeFilter: ['class'] })
        }
      }
      this.actionRow = roots.find((row) => row.style.display !== 'none')
      const branches = this.visibleRootBranches()
      this.hasRootBranch = branches.length > 0
      this.hasExpandedRoot = branches.some((node) => node.open)
    },
    visibleRootBranches() {
      return this.zTree.getNodes().filter((node) => !node.isHidden && node.isParent)
    },
    async initTree(refresh = false) {
      let treeUrl = this.treeSetting.treeUrl
      if (!treeUrl || this.loading) return
      if (refresh && treeUrl.includes('/perms/') && !treeUrl.includes('rebuild_tree')) {
        treeUrl += treeUrl.includes('?') ? '&rebuild_tree=1' : '?rebuild_tree=1'
      }
      this.loading = true
      try {
        const nodes = await this.$axios.get(treeUrl, {
          'axios-retry': {
            retries: 20,
            retryCondition: (e) =>
              axiosRetry.isNetworkOrIdempotentRequestError(e) || e.response?.status === 409,
            shouldResetTimeout: true,
            retryDelay: () => 5000
          }
        })
        if (!this.$refs.tree) return
        if (refresh) $.fn.zTree.destroy(this.iZTreeID)
        this.zTree = $.fn.zTree.init(
          $(this.$refs.tree),
          this.treeSetting,
          nodes?.length ? nodes : [{ name: this.$t('Empty') }]
        )
        if (this.$refs.menu) this.rMenu = $(this.$refs.menu)
        this.$emit('tree-init-finish', this.zTree)
      } finally {
        this.loading = false
      }
    },
    handleToolCommand(command) {
      if (command === 'refresh') return this.refresh()
      if (command === 'collapse') this.zTree?.expandAll(false)
      if (command === 'expand-root') {
        for (const node of this.visibleRootBranches()) {
          this.zTree.expandNode(node, true, false, false)
        }
      }
    },
    toggleSearch() {
      this.toggleSearchVisibility()
      if (!this.searchVisible) {
        this.treeSearchHandle.cancel()
        this.treeSearchValue = ''
        this.applySearch('')
      }
    },
    async refresh() {
      if (this.loading) return
      this.treeSearchHandle.cancel()
      this.treeSearchValue = ''
      this.treeSetting.callback?.beforeRefresh?.()
      await this.treeSetting.callback?.refresh?.()
      return this.initTree(true)
    },
    applySearch(value) {
      if (this.treeSetting.async?.enable) {
        this.filterAssetsServer(value)
      } else {
        this.filterTree(value)
      }
    },
    getCheckedNodes: function () {
      return this.zTree.getCheckedNodes(true)
    },
    recurseParent(node) {
      const parentNode = node.getParentNode()
      if (parentNode && parentNode.pId) {
        return [parentNode, ...this.recurseParent(parentNode)]
      } else if (parentNode) {
        return [parentNode]
      } else {
        return []
      }
    },
    recurseChildren(node) {
      if (!node.isParent) {
        return []
      }
      const children = node.children
      if (!children) {
        return []
      }
      let allChildren = []
      children.forEach((n) => {
        allChildren = [...children, ...this.recurseChildren(n)]
      })
      return allChildren
    },
    groupBy(array, filter) {
      const groups = {}
      array.forEach(function (o) {
        const group = JSON.stringify(filter(o))
        groups[group] = groups[group] || []
        groups[group].push(o)
      })
      return Object.keys(groups).map(function (group) {
        return groups[group]
      })
    },
    filterTree(keyword, tree = this.zTree) {
      if (!this.zTree) return
      const searchNode = tree.getNodesByFilter((node) => node.id === 'search')
      if (searchNode) tree.removeNode(searchNode[0])
      const nodes = tree.transformToArray(tree.getNodes())
      if (!keyword) {
        tree.showNodes(nodes)
        return
      }

      if (!keyword) {
        if (tree.hiddenNodes) {
          tree.showNodes(tree.hiddenNodes)
          tree.hiddenNodes = null
        }
        if (tree.expandNodes) {
          tree.expandNodes.forEach((node) => {
            if (node.id !== nodes[0].id) {
              tree.expandNode(node, false)
            }
          })
          tree.expandNodes = null
        }
        return null
      }
      let shouldShow = []
      const matchedNodes = tree.getNodesByFilter((node) => {
        return node.name.toLowerCase().indexOf(keyword.toLowerCase()) > -1
      })

      if (matchedNodes.length < 1) {
        let name = this.$t('Search')
        const assetsAmount = matchedNodes.length
        name = `${name} (${assetsAmount})`
        const newNode = {
          id: 'search',
          name: name,
          isParent: false,
          open: false
        }
        tree.addNodes(null, newNode)
      }

      matchedNodes.forEach((node) => {
        const parents = this.recurseParent(node)
        const children = this.recurseChildren(node)
        shouldShow = [...shouldShow, ...parents, ...children, node]
      })

      tree.hiddenNodes = nodes
      tree.expandNodes = shouldShow
      tree.hideNodes(nodes)
      tree.showNodes(shouldShow)
      for (const node of shouldShow) {
        if (node.isParent) {
          tree.expandNode(node, true)
        }
      }
    },
    filterAssetsServer(keyword) {
      if (!this.zTree) return
      let searchNode = this.zTree.getNodesByFilter((node) => node.id === 'search')
      if (searchNode) {
        this.zTree.removeChildNodes(searchNode[0])
        this.zTree.removeNode(searchNode[0])
      }
      const treeNodes = this.zTree.getNodes()
      if (!keyword) {
        if (treeNodes.length !== 0) {
          this.zTree.showNodes(treeNodes)
        }
        return
      }
      if (treeNodes.length !== 0) {
        this.zTree.hideNodes(treeNodes)
      }

      let treeUrl = this.treeSetting.searchUrl
        ? this.treeSetting.searchUrl
        : this.treeSetting.treeUrl
      const filterField = treeUrl.includes('?') ? `&search=${keyword}` : `?search=${keyword}`
      if (treeUrl.indexOf('assets/nodes/children/tree') > -1) {
        treeUrl = treeUrl + '&all=all'
      }
      const searchUrl = `${treeUrl}${filterField}`
      this.$axios.get(searchUrl).then((nodes) => {
        let name = this.$t('Search')
        const assetsAmount = nodes.length
        name = `${name} (${assetsAmount})`
        const newNode = {
          id: 'search',
          name: name,
          isParent: true,
          open: true,
          zAsync: true
        }
        searchNode = this.zTree.addNodes(null, newNode)[0]
        searchNode.zAsync = true

        const nodesGroupByOrg = this.groupBy(nodes, (node) => {
          return node.meta?.data?.org_name
        })

        for (const item of nodesGroupByOrg) {
          this.zTree.addNodes(searchNode, item)
        }
        searchNode.open = true
      })
    }
  }
}
</script>

<style lang="scss" scoped>
@use '../../../XTree/toolbar' as treeToolbar;

.z-tree__title {
  display: flex;
  align-items: center;
  min-width: 0;
  gap: 6px;
  padding-left: 6px;
  color: var(--tree-text-color);
  font: 400 var(--tree-title-size)/1.5 var(--tree-font-family);

  .el-icon {
    flex: none;
    color: var(--el-color-primary);
    font-size: 15px;
  }

  > span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.z-tree__search {
  @include treeToolbar.search-control;
}

.z-tree__body {
  flex: 1 1 auto;
  height: max(240px, calc(100vh - 246px));
  min-height: 0;
}

.ztree {
  position: relative;
  isolation: isolate;
  box-sizing: border-box;
  height: 100%;
  margin: 0;
  overflow: auto;
  padding: 8px 6px;
  background: transparent;
  color: var(--tree-text-color);
  font: 400 var(--tree-font-size)/1.5 var(--tree-font-family);
  scrollbar-width: thin;
  scrollbar-color: var(--el-border-color) transparent;

  // Keep the optional checkbox before the toggle so the chevron and folder stay together.
  :deep(li) {
    display: grid;
    grid-template-columns: auto 24px minmax(0, 1fr) auto;
    align-items: center;
    font: inherit;
    line-height: var(--tree-row-height, 28px);

    > .x-tree__root-actions {
      grid-column: 4;
      grid-row: 1;
      // Keep the row hovered in the space above and below the buttons.
      align-self: stretch;
    }

    > ul {
      grid-column: 1 / -1;
      padding-left: var(--tree-indent, 16px);
      font: inherit;
    }

    > a {
      display: flex;
      align-items: center;
      grid-column: 3;
      gap: 7px;
      height: var(--tree-row-height, 28px);
      padding: 0 8px 0 calc(var(--x-tree-icon-gap) - var(--x-tree-toggle-padding));
      border: 0;
      box-shadow: none;
      background: transparent;
      color: inherit !important;
      font: inherit;
      opacity: 1;

      .node_name {
        overflow: hidden;
        text-overflow: ellipsis;
        font: inherit;
      }

      input.rename {
        box-sizing: border-box;
        min-width: 0;
        width: 100%;
        height: 24px;
        padding: 0 5px;
        border: 1px solid var(--el-color-primary);
        border-radius: var(--list-corner-radius, 4px);
        outline: none;
        background: var(--el-bg-color);
        color: var(--el-text-color-primary);
        font: inherit;
      }

      &:is(.curSelectedNode, .curSelectedNode_Edit, .tmpTargetNode_inner) {
        color: var(--tree-active-color) !important;
      }
    }

    &:has(> :is(a, span):hover)::before,
    &:focus-visible::before,
    &:has(> a:is(.curSelectedNode, .curSelectedNode_Edit, .tmpTargetNode_inner))::before {
      content: '';
      position: absolute;
      inset-inline: 6px;
      align-self: start;
      z-index: -1;
      height: var(--tree-row-height, 28px);
      border-radius: var(--list-corner-radius, 4px);
      background: var(--tree-hover-bg);
      pointer-events: none;
    }

    &:focus-visible::before {
      box-shadow: inset 0 0 0 2px var(--el-color-primary);
    }

    &:has(> a:is(.curSelectedNode, .curSelectedNode_Edit, .tmpTargetNode_inner))::before {
      background: var(--tree-active-bg);
    }

    span.button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex: none;
      width: var(--x-tree-icon-size, 14px);
      height: var(--tree-row-height, 28px);
      padding: 0;
      margin: 0;
      color: var(--el-text-color-secondary);
      filter: none;

      &::before {
        padding: 0;
        font-size: 12px;
        line-height: 1;
        color: inherit;
      }

      &.ico_open,
      &.ico_close,
      &.ico_docu {
        color: var(--el-color-primary);
      }

      &.ico_open::before,
      &.ico_close::before {
        -webkit-font-smoothing: antialiased;
        transform: translateY(1px);
      }

      &.switch {
        grid-area: 1 / 2;
        justify-self: end;
        width: calc(var(--x-tree-toggle-icon-size) + 2 * var(--x-tree-toggle-padding));
        color: var(--tree-chevron-color);

        &[class*='_docu'] {
          cursor: default;
        }

        &[class*='_close']::before,
        &[class*='_open']::before {
          content: '';
          width: var(--x-tree-toggle-icon-size);
          height: var(--x-tree-toggle-icon-size);
          background: currentColor;
          mask: url('@/icons/svg/tree-chevron.svg') center / contain no-repeat;
          transform: translateX(var(--tree-chevron-offset));
          transition: transform 0.15s ease-out;
        }

        &[class*='_open']::before {
          transform: rotate(90deg);
        }
      }

      &.chk[class*='checkbox_'] {
        position: relative;
        grid-area: 1 / 1;
        margin-left: 4px;
        cursor: pointer;

        &::before {
          content: '';
          box-sizing: border-box;
          width: 14px;
          height: 14px;
          border: 1px solid var(--el-border-color);
          border-radius: var(--list-compact-radius);
          background: var(--el-bg-color);
        }

        &:hover::before {
          border-color: var(--el-color-primary);
        }

        &:is([class*='checkbox_true'], [class*='_part'])::before {
          border-color: var(--el-color-primary);
          background: var(--el-color-primary);
        }

        &[class*='checkbox_true']::after {
          content: '';
          position: absolute;
          width: 4px;
          height: 8px;
          border: solid var(--el-color-white);
          border-width: 0 1.5px 1.5px 0;
          transform: translateY(-1px) rotate(45deg);
        }

        &[class*='_part']::after {
          content: '';
          position: absolute;
          width: 8px;
          height: 2px;
          border: 0;
          background: var(--el-color-white);
          transform: none;
        }

        &[class*='_disable'] {
          cursor: not-allowed;
          opacity: 0.65;

          &[class*='checkbox_false']::before {
            background: var(--el-fill-color);
          }
        }
      }
    }
  }
}

.rMenu {
  position: fixed;
  visibility: hidden;
  z-index: 2000;

  > ul {
    position: static;
    visibility: inherit;
    margin: 0;
    overflow: auto;
    list-style: none;
  }
}
</style>
