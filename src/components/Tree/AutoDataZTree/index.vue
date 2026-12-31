<template>
  <DataZTree
    v-bind="treeAttrs"
    ref="dataztree"
    :setting="treeSetting"
    class="data-z-tree"
    v-on="forwardedListeners"
  >
    <template v-if="$slots['toolbar-prepend']" #toolbar-prepend>
      <slot name="toolbar-prepend" />
    </template>
    <template #rMenu>
      <template v-for="item in menu" :key="item.id">
        <li
          v-if="hasMenuItem(item)"
          :id="item.id"
          :class="{ 'is-disabled': checkDisabled(item) }"
          class="rmenu el-dropdown-menu__item"
          role="menuitem"
          :tabindex="checkDisabled(item) ? -1 : 0"
          @click="onMenuItemClick(item)"
        >
          <Icon :icon="item.icon" class="x-tree-tools__icon" /> {{ item.name }}
        </li>
        <li v-if="item.divided" class="x-tree-tools__divider" />
      </template>
      <slot name="rMenu" />
    </template>
  </DataZTree>
</template>

<script>
import { h } from 'vue'
import Icon from '@/components/Widgets/Icon'
import $ from '@/utils/jquery-vendor'
import { APP_ENV, withBaseApi } from '@/utils/env'
import { getErrorResponseMsg, getShowCurrentAssetValue } from '@/utils/common/index'
import { omitVueListeners, pickVueListeners } from '@/utils/vue'
import { mapGetters } from 'vuex'
import DataZTree from '../DataZTree/index.vue'
import * as _ from 'lodash-es'

export default {
  name: 'AutoDataZTree',
  components: {
    DataZTree,
    Icon
  },
  inheritAttrs: false,
  props: {
    setting: {
      type: Object,
      default: () => {}
    }
  },
  data() {
    return {
      defaultMenu: [
        {
          id: 'm_create',
          name: this.$t('CreateNode'),
          icon: 'tree-folder-add',
          callback: this.createTreeNode,
          has: () => this.setting.showCreate
        },
        {
          id: 'm_edit',
          name: this.$t('EditNode'),
          icon: 'fa-pen-to-square',
          callback: this.editTreeNode,
          has: () => this.setting.showUpdate
        },
        {
          id: 'm_del',
          name: this.$t('DeleteNode'),
          icon: 'fa-square-minus',
          callback: this.removeTreeNode,
          has: () => this.setting.showDelete
        }
      ],
      defaultSetting: {
        showDefaultMenu: true,
        showMenu: false,
        showCreate: true,
        showDelete: true,
        showUpdate: true,
        showSearch: false,
        customTreeHeaderName: this.$t('AssetTree'),
        selectSyncToRoute: true,
        async: {
          enable: true,
          url:
            APP_ENV === 'production'
              ? `${this.setting.treeUrl}`
              : withBaseApi(this.setting.treeUrl),
          autoParam: ['id=key', 'name=n', 'level=lv'],
          type: 'get',
          headers: {
            'X-JMS-ORG': this.$store.getters.currentOrg ? this.$store.getters.currentOrg.id : ''
          }
        },
        callback: {
          onRightClick: this.onRightClick.bind(this),
          onRename: this.onRename.bind(this),
          onSelected: this.onSelected.bind(this),
          beforeDrop: this.beforeDrop.bind(this),
          onDrop: this.onDrop.bind(this),
          refresh: this.refresh.bind(this),
          onAsyncSuccess: this.onAsyncSuccess.bind(this)
        },
        hasRightMenu: true
      },
      currentNode: '',
      currentNodeId: '',
      dropConfirming: false,
      isUnmounted: false
    }
  },
  computed: {
    ...mapGetters(['currentOrg']),
    treeSetting() {
      this.$log.debug('Settings: ', this.setting)
      // 必须 merge 到新对象,否则会就地修改响应式的 this.defaultSetting(本计算属性的依赖),
      // 形成自触发循环,导致反复重渲染 / 重新初始化树 / 重复请求
      return _.merge({}, this.defaultSetting, this.setting)
    },
    treeAttrs() {
      return omitVueListeners(this.$attrs)
    },
    forwardedListeners() {
      return pickVueListeners(this.$attrs)
    },
    zTree() {
      return this.$refs.dataztree.zTree
    },
    rMenu() {
      return this.$refs.dataztree.rMenu
    },
    menu() {
      let menu = []
      if (this.setting.showDefaultMenu) {
        menu = menu.concat(this.defaultMenu)
      }
      if (this.setting.menu && this.setting.menu.length > 0) {
        menu = menu.concat(this.setting.menu)
      }
      return menu
    }
  },
  beforeUnmount() {
    this.isUnmounted = true
    this.hideRMenu()
  },
  deactivated() {
    if (this.$refs.dataztree) this.hideRMenu()
  },
  methods: {
    checkDisabled(item) {
      let disabled = item.disabled
      if (typeof disabled === 'function') {
        disabled = disabled(this.currentNode)
      }
      if (typeof disabled === 'undefined') {
        disabled = false
      }
      return disabled
    },
    hasMenu(node) {
      return false
    },
    hasMenuItem(item) {
      let has = item.has
      if (typeof has === 'function') {
        has = has(this.currentNode)
      }
      if (typeof has === 'undefined') {
        has = true
      }
      return has
    },
    onMenuItemClick(item) {
      if (this.checkDisabled(item)) return
      item.callback(this.currentNode)
      this.hideRMenu()
    },
    onAsyncSuccess(event, treeId, treeNode, msg) {
      const nodes = JSON.parse(msg)
      nodes.forEach((node) => {
        if (treeNode.checked) {
          const currentNode = this.zTree.getNodeByParam('id', node.id, null)
          currentNode.checked = true
          this.zTree.updateNode(currentNode)
        }
      })
    },
    refreshTree: function () {
      // const refreshIconRef = $('#tree-refresh')
      // refreshIconRef.click()
    },
    editTreeNode: function () {
      this.hideRMenu()
      const currentNode = this.zTree.getSelectedNodes()[0]
      if (!currentNode) {
        return
      }
      if (currentNode) {
        // 从节点名称中提取资产数量并保存
        const nameMatch = currentNode.name.match(/^(.+?)\s*\((\d+)\)$/)

        if (nameMatch) {
          const pureName = nameMatch[1]
          const assetsAmount = parseInt(nameMatch[2])

          currentNode.name = pureName
          currentNode.meta.data['assetsAmount'] = assetsAmount // 保存资产数量，确保重命名时不会丢失
        } else {
          currentNode.name = currentNode.meta.data.value
        }
      }
      this.zTree.editName(currentNode)
    },
    hideRMenu: function () {
      if (this.rMenu) this.rMenu.css({ visibility: 'hidden' })
      $('body').unbind('mousedown', this.onBodyMouseDown)
      $('body').unbind('keydown', this.onBodyKeyDown)
    },
    // Request URL: http://localhost/api/v1/assets/assets/?node_id=ID&show_current_asset=null&draw=2&limit=15&offset=0&_=1587022917769
    onSelected: function (event, treeNode) {
      const show_current_asset = getShowCurrentAssetValue(this.$cookie)
      if (!this.setting.url) {
        return
      }
      let combinator = '?'
      if (this.setting.url.indexOf('?') !== -1) {
        combinator = '&'
      }
      let url = ''
      const query = { ...this.$route.query }
      const objectId = treeNode.meta.data.id
      if (treeNode.meta.type === 'node') {
        this.currentNode = treeNode
        this.currentNodeId = treeNode.meta.data.id
        query['node'] = this.currentNodeId
        query['asset'] = ''
        url = `${this.setting.url}${combinator}node_id=${objectId}&show_current_asset=${show_current_asset}`
      } else if (treeNode.meta.type === 'asset') {
        query['asset'] = treeNode.meta.data?.id || treeNode.id
        query['node'] = ''
        url = `${this.setting.url}${combinator}asset_id=${query.asset}&show_current_asset=${show_current_asset}`
      }
      if (this.setting.selectSyncToRoute) {
        this.$router.push({ query })
      }
      this.$emit('urlChange', url)
    },
    removeTreeNode: function () {
      this.hideRMenu()
      const currentNode = this.zTree.getSelectedNodes()[0]
      if (!currentNode) {
        return
      }
      this.$axios
        .delete(`${this.treeSetting.nodeUrl}${currentNode.meta.data.id}/`)
        .then(() => {
          this.$message.success(this.$tc('DeleteSuccessMsg'))
          this.zTree.removeNode(currentNode)
          this.refreshTree()
        })
        .catch(() => {
          // this.$message.error(this.$tc('DeleteErrorMsg') + ' ' + error)
        })
    },
    onRename: function (event, treeId, treeNode, isCancel) {
      const currentNodeId = this.currentNodeId || treeNode.meta.data?.id || ''
      const url = `${this.treeSetting.nodeUrl}${currentNodeId}/`
      if (isCancel) {
        return
      }

      const originalAssetsAmount = treeNode.meta.data['assetsAmount'] || 0

      this.$axios
        .patch(url, { value: treeNode.name })
        .then((res) => {
          treeNode.name = treeNode.name + ' (' + originalAssetsAmount + ')'
          treeNode.meta.data = Object.assign({}, treeNode.meta.data, res)
          treeNode.meta.data['assetsAmount'] = originalAssetsAmount

          this.zTree.updateNode(treeNode)
          this.$message.success(this.$tc('UpdateSuccessMsg'))
        })
        .finally(() => {
          this.refreshTree()
        })
    },
    onBodyMouseDown(event) {
      if (!this.rMenu?.[0]?.contains(event.target)) this.hideRMenu()
    },
    onBodyKeyDown(event) {
      if (event.key === 'Escape') this.hideRMenu()
      if (['Enter', ' '].includes(event.key) && this.rMenu[0].contains(event.target)) {
        event.preventDefault()
        event.target.click()
      }
    },
    showRMenu(type, x, y) {
      this.hideRMenu()
      const menu = this.rMenu.find('ul')[0]
      const viewportGap = 8

      this.rMenu.css({ top: 0, left: 0, visibility: 'hidden' })
      $(menu).css({ display: 'block', maxHeight: 'none' })

      const menuWidth = menu.offsetWidth
      const menuHeight = menu.scrollHeight
      const availableBelow = window.innerHeight - y - viewportGap
      const availableAbove = y - viewportGap
      const openAbove = menuHeight > availableBelow && availableAbove > availableBelow
      const availableHeight = Math.max(openAbove ? availableAbove : availableBelow, 0)
      const renderedHeight = Math.min(menuHeight, availableHeight)
      const top = openAbove ? y - renderedHeight : y
      const left = Math.min(Math.max(x, viewportGap), window.innerWidth - menuWidth - viewportGap)

      $(menu).css({ maxHeight: `${availableHeight}px` })
      this.rMenu.css({
        top: `${Math.max(top, viewportGap)}px`,
        left: `${Math.max(left, viewportGap)}px`,
        visibility: 'visible'
      })
      menu.querySelector('[role="menuitem"]:not(.is-disabled)')?.focus({ preventScroll: true })
      $('body').bind('mousedown', this.onBodyMouseDown)
      $('body').bind('keydown', this.onBodyKeyDown)
    },
    onRightClick: function (event, treeId, treeNode) {
      let showMenu = this.setting.showMenu
      if (typeof showMenu === 'function') {
        showMenu = showMenu(treeNode)
      }
      if (!showMenu) {
        return
      }
      if (!treeNode) {
        return
      }
      this.currentNode = treeNode
      this.currentNodeId = treeNode.meta?.data?.id || treeNode.id
      // 屏蔽收藏资产
      if (treeNode?.id === '-12') {
        return
      }
      if (
        !treeNode &&
        event.target.tagName.toLowerCase() !== 'button' &&
        $(event.target).parents('a').length === 0
      ) {
        this.zTree.cancelSelectedNode()
        this.showRMenu('root', event.clientX, event.clientY)
      } else if (treeNode && !treeNode.noR) {
        this.zTree.selectNode(treeNode)
        this.currentNodeId = treeNode.meta?.data?.id || treeNode.id
        this.showRMenu('node', event.clientX, event.clientY)
      }
    },
    isDescendantNode(ancestorNode, candidateNode) {
      let current = candidateNode?.getParentNode?.()
      while (current) {
        if (
          current === ancestorNode ||
          (Boolean(current.tId) && current.tId === ancestorNode?.tId)
        ) {
          return true
        }
        current = current.getParentNode?.()
      }
      return false
    },
    canDropNodes(treeNodes, targetNode) {
      if (!targetNode || !Array.isArray(treeNodes) || treeNodes.length === 0) {
        return false
      }
      if (
        treeNodes.some(
          (node) =>
            node === targetNode ||
            (Boolean(node?.tId) && node.tId === targetNode.tId) ||
            this.isDescendantNode(node, targetNode)
        )
      ) {
        return false
      }
      const hasCustomOnDrop = typeof this.setting?.callback?.onDrop === 'function'
      if (hasCustomOnDrop) {
        return true
      }
      const isDroppableNode = (node) =>
        Boolean(node?.meta?.data?.id) && (!node?.meta?.type || node.meta.type === 'node')
      const hasValidNodes =
        Boolean(this.treeSetting?.nodeUrl) &&
        isDroppableNode(targetNode) &&
        treeNodes.every(isDroppableNode)
      if (!hasValidNodes) {
        return false
      }
      return !treeNodes.every(
        (node) => Boolean(node?.parentTId) && node.parentTId === targetNode.tId
      )
    },
    beforeDrop: function (treeId, treeNodes, targetNode, moveType, isCopy) {
      if (!this.dropConfirming && this.canDropNodes(treeNodes, targetNode)) {
        void this.confirmDrop(treeId, treeNodes, targetNode, moveType, isCopy)
      }
      return false
    },
    async confirmDrop(treeId, treeNodes, targetNode, moveType, isCopy) {
      const treeNodesNames = treeNodes.map((node) => node.name)
      const msg = this.$t('DropConfirmMsg', {
        src: treeNodesNames.join(','),
        dst: targetNode.name
      })
      this.dropConfirming = true
      try {
        try {
          await this.$confirm(msg, this.$t('NodeMoveConfirmTitle'), {
            customClass: 'tree-move-confirm',
            type: 'info',
            icon: () => h(Icon, { icon: 'tree-nodes' }),
            confirmButtonText: this.$t('Confirm'),
            cancelButtonText: this.$t('Cancel')
          })
        } catch {
          return
        }
        if (this.isUnmounted) {
          return
        }
        const customOnDrop =
          typeof this.setting?.callback?.onDrop === 'function' ? this.setting.callback.onDrop : null
        if (customOnDrop) {
          const resultNodes = this.moveDroppedNodes(
            this.$refs.dataztree?.zTree,
            treeNodes,
            targetNode,
            moveType || 'inner',
            { allowReAsync: false, isCopy: Boolean(isCopy) }
          )
          customOnDrop(null, treeId, resultNodes, targetNode, moveType, isCopy)
          return
        }
        const moved = await this.onDrop(null, treeId, treeNodes, targetNode, moveType)
        if (!moved || this.isUnmounted) {
          return
        }
        this.moveDroppedNodes(this.$refs.dataztree?.zTree, treeNodes, targetNode, 'inner', {
          allowReAsync: true
        })
      } finally {
        this.dropConfirming = false
      }
    },
    moveDroppedNodes(
      zTree,
      treeNodes,
      targetNode,
      moveType = 'inner',
      { allowReAsync = true, isCopy = false } = {}
    ) {
      if (!zTree) {
        return treeNodes
      }
      const shouldReAsyncTarget =
        allowReAsync &&
        !isCopy &&
        moveType === 'inner' &&
        Boolean(zTree.setting?.async?.enable) &&
        Boolean(targetNode?.isParent) &&
        !targetNode.zAsync &&
        !(Array.isArray(targetNode.children) && targetNode.children.length > 0) &&
        typeof zTree.removeNode === 'function' &&
        typeof zTree.reAsyncChildNodes === 'function'
      if (shouldReAsyncTarget) {
        treeNodes.forEach((node) => zTree.removeNode(node))
        zTree.reAsyncChildNodes(targetNode, 'refresh', false)
        return treeNodes
      }
      const orderedNodes = moveType === 'next' ? [...treeNodes].reverse() : treeNodes
      let resultNodes = treeNodes
      if (isCopy) {
        if (typeof zTree.copyNode !== 'function') {
          return treeNodes
        }
        const copied = orderedNodes.map((node) => zTree.copyNode(targetNode, node, moveType, false))
        resultNodes = (moveType === 'next' ? copied.reverse() : copied).filter(Boolean)
      } else {
        if (typeof zTree.moveNode !== 'function') {
          return treeNodes
        }
        orderedNodes.forEach((node) => {
          zTree.moveNode(targetNode, node, moveType, false)
        })
      }
      resultNodes.forEach((node, index) => {
        zTree.selectNode?.(node, index > 0)
      })
      return resultNodes
    },
    onDrop: function (event, treeId, treeNodes, targetNode, moveType) {
      const treeNodesIds = treeNodes.map((node) => node?.meta?.data?.id).filter(Boolean)
      const targetNodeId = targetNode?.meta?.data?.id
      if (!this.treeSetting?.nodeUrl || !targetNodeId || treeNodesIds.length === 0) {
        return Promise.resolve(false)
      }
      const theUrl = `${this.treeSetting.nodeUrl}${targetNodeId}/children/add/`
      return this.$axios
        .put(theUrl, {
          nodes: treeNodesIds
        })
        .then(() => {
          this.$message.success(this.$tc('UpdateSuccessMsg'))
          return true
        })
        .catch((error) => {
          this.$message.error(`${this.$tc('UpdateErrorMsg')} ${getErrorResponseMsg(error)}`)
          return false
        })
    },
    createTreeNode: function () {
      this.hideRMenu()
      const parentNode = this.zTree.getSelectedNodes()[0]
      if (!parentNode) {
        return
      }
      this.zTree.expandNode(parentNode, true, false, true, false)
      // http://localhost/api/v1/assets/nodes/85aa4ee2-0bd9-41db-9079-aa3646448d0c/children/
      const url = `${this.treeSetting.nodeUrl}${parentNode.meta.data.id}/children/`
      this.$axios
        .post(url, {})
        .then((data) => {
          const newNode = {
            id: data['key'],
            name: data['value'],
            pId: parentNode.id,
            isParent: true,
            meta: {
              data: data,
              type: 'node'
            }
          }
          newNode.checked = this.zTree.getSelectedNodes()[0].checked
          this.zTree.addNodes(parentNode, 0, newNode)
          const node = this.zTree.getNodeByParam('id', newNode.id, parentNode)
          this.currentNodeId = node.meta.data.id || newNode.id
          this.zTree.editName(node)
          this.$message.success(this.$tc('CreateSuccessMsg'))
        })
        .catch((error) => {
          this.$message.error(this.$tc('CreateErrorMsg') + ' ' + error)
        })
    },
    refresh: function () {},
    getSelectedNodes: function () {
      return this.zTree.getSelectedNodes()
    },
    getNodes: function () {
      return this.zTree.getNodes()
    },
    selectNode: function (node) {
      return this.zTree.selectNode(node)
    }
  }
}
</script>
