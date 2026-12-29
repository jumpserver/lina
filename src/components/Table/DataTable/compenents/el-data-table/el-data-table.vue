<template>
  <div v-bind="rootAttrs" :class="rootClass" :style="rootStyle">
    <template v-if="showNoData && !showSkeleton">
      <!--@slot 获取数据为空时的内容-->
      <slot name="no-data" />
    </template>
    <template v-else>
      <div
        ref="tableSurface"
        :class="[
          'el-data-table__surface',
          {
            'is-paginated': showPagination,
            'is-empty': !showSkeleton && data.length === 0,
            'is-loading-rows': showSkeleton,
            'is-initial-load': isInitialLoad
          }
        ]"
        :style="tableSurfaceStyle"
      >
        <!--
          过滤 selection 相关事件的透传，避免父组件收到 el-table 原生的“当前页” selection，
          导致跨页选择（persistSelection）被覆盖，只剩当页数据。
          选择事件统一走 selectStrategy，在内部维护全量 selected 并向外 emit。
        -->
        <div
          ref="tableBody"
          :aria-busy="showSkeleton"
          class="el-data-table__body"
          @pointermove.passive="trackColumnDivider"
          @pointerleave="clearColumnDivider"
          @scroll.capture.passive="clearColumnDivider"
          @pointerdown.capture="handleColumnEdgeDown"
          @click.capture="handleTableClick"
          @dblclick.capture="handleTableClick"
        >
          <el-table
            v-bind="tableAttrs"
            :key="tableModeKey"
            ref="table"
            :style="preparingColumns ? { visibility: 'hidden' } : undefined"
            :data="data"
            :height="fillHeight ? '100%' : tableAttrs.height"
            :native-scrollbar="false"
            scrollbar-always-on
            :row-class-name="rowClassName"
            @select="selectStrategy.onSelect"
            v-on="forwardListeners"
            @selection-change="selectStrategy.onSelectionChange"
            @select-all="handleSelectAll($event, canSelect)"
            @sort-change="onSortChange"
            @cell-mouse-enter="(_, column) => (hoveredColumn = column?.id)"
            @cell-mouse-leave="hoveredColumn = null"
          >
            <template v-if="isTree">
              <el-data-table-column
                v-bind="{ align: columnsAlign, ...columns[0] }"
                v-if="hasSelect"
                key="selection-key"
              />
              <el-data-table-column
                v-bind="treeControlColumn"
                :key="treeControlColumn.prop || 'tree-ctrl'"
              >
                <template #default="scope">
                  <span v-for="space in scope.row._level" :key="space" class="ms-tree-space" />
                  <span
                    v-if="iconShow(scope.$index, scope.row)"
                    class="tree-ctrl"
                    @click="toggleExpanded(scope.$index)"
                  >
                    <el-icon><component :is="scope.row._expanded ? 'Minus' : 'Plus'" /></el-icon>
                  </span>
                  {{ scope.row[treeLabelProp] }}
                </template>
              </el-data-table-column>

              <el-data-table-column
                v-bind="{ align: columnsAlign, ...col }"
                v-for="col in treeDataColumns"
                :key="col.prop"
              />
            </template>

            <!--非树-->
            <template v-else>
              <el-data-table-column
                v-if="hasSelection"
                :align="selectionAlign"
                :fixed="selectionFixed"
                :selectable="canSelect"
                :width="selectionWidth || undefined"
                type="selection"
              />
              <el-table-column
                v-bind="getColumnBindProps(col)"
                v-for="col in displayColumns"
                :key="col.prop"
                :filter-method="typeof col.filterMethod === 'function' ? col.filterMethod : null"
                :filter-multiple="false"
                :filters="!hasColumnMenu(col) && col.filters?.length ? col.filters : null"
                :filtered-value="activeColumnFilters[col.prop]"
                :formatter="getColumnFormatter(col)"
                :title="col.label"
                :prop="col.prop"
              >
                <template #filter-icon>
                  <svg-icon icon-class="column-filter" />
                </template>
                <template #header="{ column }">
                  <span
                    class="column-header-label"
                    :class="{ 'is-column-hovered': hoveredColumn === column.id }"
                  >
                    <span
                      class="column-header-content"
                      :class="{ 'is-column-draggable': isColumnDraggable(col) }"
                      :data-column-prop="col.prop"
                    >
                      <ActionColumnHeader
                        v-if="isActionColumn(col) && !col.hideHeaderLabel"
                        :label="col.label"
                      />
                      <span v-else-if="!col.hideHeaderLabel" :title="col.label">{{
                        col.label
                      }}</span>
                      <el-tooltip
                        v-if="col.helpTip"
                        :trigger="['hover', 'focus']"
                        effect="dark"
                        placement="bottom"
                        popper-class="help-tips"
                      >
                        <template #content>
                          <div v-sanitize="col.helpTip" />
                        </template>
                        <i
                          :aria-label="col.label"
                          class="fa fa-question-circle-o column-help-tip-icon"
                          role="img"
                          tabindex="0"
                          @click.stop
                          @mousedown.stop
                        />
                      </el-tooltip>
                    </span>
                  </span>
                  <ColumnFilterMenu
                    v-if="hasColumnMenu(col)"
                    :label-filter="
                      col.prop === 'labels' && columnLabelFilter?.enabled ? columnLabelFilter : null
                    "
                    :list-url="url"
                    :column="col"
                    :selected="activeColumnFilters[col.prop]"
                    @change="
                      $emit('filter-change', {
                        [col.columnKey || col['column-key'] || col.prop]: $event
                      })
                    "
                  />
                  <button
                    v-if="col.pinState?.visible"
                    :aria-label="$t(col.pinState.pinned ? 'UnpinColumn' : 'PinColumn')"
                    class="column-pin-button"
                    :class="{ 'is-pinned': col.pinState.pinned }"
                    v-button-tooltip="$t(col.pinState.pinned ? 'UnpinColumn' : 'PinColumn')"
                    type="button"
                    @click.stop="$emit('column-pin-toggle', col.prop)"
                    @mousedown.stop
                  >
                    <svg-icon :icon-class="col.pinState.pinned ? 'list-pin-filled' : 'list-pin'" />
                  </button>
                  <span
                    v-if="tableAttrs.border"
                    class="column-resize-handle is-start"
                    aria-hidden="true"
                    @touchstart.stop.passive
                  />
                  <span
                    v-if="tableAttrs.border && column.resizable"
                    class="column-resize-handle is-end"
                    :class="{ 'last-column-resize': tableAttrs.allowDragLastColumn !== false }"
                    aria-hidden="true"
                    @touchstart.stop.passive
                    @click.stop
                  />
                </template>

                <template
                  v-if="hasComponentFormatter(col) && !hasCellActions(col)"
                  #default="{ row: tableRow, $index }"
                >
                  <component
                    :is="getFormatterComponent(col)"
                    :key="tableRow.id"
                    v-bind="getCellProps(col, tableRow, $index)"
                  />
                </template>
              </el-table-column>
            </template>
            <template v-if="loadFailed && loadErrorMessage" #empty>
              <span role="alert">{{ loadErrorMessage }}</span>
              <el-button link type="primary" :disabled="tableLoading" @click="getList()">{{
                $t('Retry')
              }}</el-button>
            </template>
            <slot />
          </el-table>
          <TableSkeleton
            v-if="showSkeleton"
            :preview="preparingColumns && tableAttrs.showHeader !== false"
            :rows="loadingRowCount"
            :selection-width="selectionColumnWidth"
          />
        </div>

        <div v-if="showPagination" :inert="showSkeleton" class="el-data-table__pagination-viewport">
          <el-pagination
            v-bind="{
              popperClass: 'list-page-size-options',
              ...normalizedExtraPaginationAttrs,
              currentPage: paginationCurrentPage,
              pageSize: paginationPageSize,
              background: paginationBackground,
              layout: effectivePaginationLayout,
              pageSizes: paginationSizes,
              total: total || 0,
              'onUpdate:current-page': handleCurrentChange,
              'onUpdate:page-size': handleSizeChange
            }"
          >
            <template v-if="pageSizeSelect" #default>
              <span class="el-pagination__sizes">
                <component
                  :is="pageSizeSelect"
                  :value="paginationPageSize"
                  :options="pageSizeOptions"
                  :fit-content="false"
                  popper-class="settings-page-size-options"
                  :disabled="normalizedExtraPaginationAttrs.disabled"
                  :size="normalizedExtraPaginationAttrs.size"
                  :validate-event="false"
                  @change="handleSizeChange"
                />
              </span>
            </template>
          </el-pagination>
        </div>
      </div>

      <the-dialog
        ref="dialog"
        :button-size="buttonSize"
        :dialog-attrs="dialogAttrs"
        :edit-title="iDialogEditTitle"
        :form="form"
        :form-attrs="formAttrs"
        :new-title="iDialogNewTitle"
        :view-title="iDialogViewTitle"
        @confirm="onConfirm"
      >
        <template #default="scope">
          <!-- @slot 表单作用域插槽。当编辑、查看时传入row；新增时row=null -->
          <slot :row="scope.row" name="form" />
        </template>
      </the-dialog>
    </template>
  </div>
</template>

<script>
import { omitVueListeners, pickVueListeners } from '@/utils/vue'
import { h, inject, markRaw, toRaw } from 'vue'
import { useLocale } from 'element-plus'
import merge from 'deepmerge'
import { debounce as _debounce } from 'lodash-es'
import { get as _get } from 'lodash-es'
import { isEmpty as _isEmpty } from 'lodash-es'
import { values as _values } from 'lodash-es'
import ColumnFilterMenu from './components/ColumnFilterMenu.vue'
import ActionColumnHeader from '@/components/Table/ActionColumnHeader.vue'
import CellActions from '@/components/Table/CellActions.vue'
import DeleteActionFormatter from '@/components/Table/TableFormatters/DeleteActionFormatter.vue'
import TableSkeleton from '@/components/Table/TableSkeleton.vue'
import ElDataTableColumn from './components/el-data-table-column'
import SelfLoadingButton from './components/self-loading-button.vue'
import TheDialog, { dialogModes } from './components/the-dialog.vue'
import getLocatedSlotKeys from './utils/extract-keys'
import isFalsey from './utils/is-falsey'
import { filterStaticRows } from '../../../TagSearch/expression'
import * as queryUtil from './utils/query'
import transformSearchImmediatelyItem from './utils/search-immediately-item'
import getSelectStrategy from './utils/select-strategy'
import { fitPager } from '@/components/Table/Pagination/useListPager'
import inputModality from '@/components/Settings/inputModality'
import { isColumnDraggable } from '@/components/Table/AutoDataTable/column-order'
import {
  getColumnDivider,
  getColumnFitWidth,
  getColumnMinWidth,
  getColumnWidthLimit,
  getColumnWidthPreview,
  getSelectionColumnWidth,
  isColumnResizeEdge
} from '@/components/Table/AutoDataTable/column-width'
import { useTableContentHeight } from './useTableContentHeight'

const defaultFirstPage = 1
const noPaginationDataPath = 'payload'
const copyableFields = new Set([
  'username',
  'email',
  'address',
  'asset_address',
  'asset_ip',
  'provider.address',
  'asset',
  'account',
  'user',
  'asset_display',
  'account_display',
  'user_display'
])

export default {
  name: 'ElDataTable',
  mixins: [inputModality],
  inject: {
    isTreeTableUrl: { default: null }
  },
  components: {
    ActionColumnHeader,
    ColumnFilterMenu,
    TableSkeleton,
    SelfLoadingButton,
    TheDialog,
    ElDataTableColumn
  },
  inheritAttrs: false,
  setup(props) {
    const { t: translateElement } = useLocale()
    return {
      ...useTableContentHeight(() => props.fillHeight),
      columnLabelFilter: inject('columnLabelFilter', null),
      translateElement
    }
  },

  props: {
    /**
     * 请求url, 如果为空, 则不会发送请求; 改变url, 则table会重新发送请求
     */
    url: {
      type: String,
      default: ''
    },
    loadErrorMessage: String,
    request: {
      type: Function,
      default: null
    },
    /**
     * 主键，默认值 id，
     * 修改/删除时会用到,请求会根据定义的属性值获取主键,即row[this.id]
     */
    id: {
      type: String,
      default: 'id'
    },
    /**
     * 分页请求的第一页的值(有的接口0是第一页)
     */
    firstPage: {
      type: Number,
      default: defaultFirstPage
    },
    /**
     * 渲染组件的分页数据在接口返回的数据中的路径, 嵌套对象使用.表示即可
     */
    dataPath: {
      type: String,
      default: 'payload.content'
    },
    /**
     * 分页数据的总数在接口返回的数据中的路径, 嵌套对象使用.表示即可
     */
    totalPath: {
      type: String,
      default: 'payload.totalElements'
    },
    /**
     * 请求的时候如果接口需要的页码的查询 key 不同的时候可以指定
     */
    pageKey: {
      type: String,
      default: 'page'
    },
    /**
     * 请求的时候如果接口需要的分页数量的查询 key 不同的时候可以指定
     */
    pageSizeKey: {
      type: String,
      default: 'size'
    },
    searchFields: { type: Set, default: () => new Set() },
    columnFilterQuery: { type: Object, default: null },
    /**
     * 列属性设置, 详情见element-ui官网
     * @link https://element.eleme.cn/2.4/#/zh-CN/component/table#table-column-attributes
     */
    columns: {
      type: Array,
      default() {
        return []
      }
    },
    /**
     * 请求之前可以转换query的内容, 提供一种方式可以让自定义query, 如有的分页用的是offset机制, offset = page * size, limit = size
     */
    transformQuery: {
      type: Function,
      default: null
    },
    /**
     * 查询字段渲染, 配置参考el-form-renderer
     * @link https://femessage.github.io/el-form-renderer/
     */
    searchForm: {
      type: Array,
      default() {
        return []
      }
    },
    searchDelay: { type: Number, default: 300 },
    preserveSortOnSearch: Boolean,
    sortPreference: Object,
    /**
     * 是否开启搜索栏折叠功能
     */
    canSearchCollapse: {
      type: Boolean,
      default: false
    },
    /**
     * 点击查询按钮, 查询前执行的函数，参数form表单数据，需要返回Promise
     */
    beforeSearch: {
      type: Function,
      default() {}
    },
    /**
     * 单选, 适用场景: 不可以批量删除
     */
    single: {
      type: Boolean,
      default: false
    },
    /**
     * 切换页面时，已勾选项不会丢失
     */
    persistSelection: {
      type: Boolean,
      default: false
    },
    /**
     * 是否有操作列
     */
    hasOperation: {
      type: Boolean,
      default: true
    },
    /**
     * 操作列的自定义按钮, 渲染的是element-ui的button, 支持包括style在内的以下属性:
     * {type: '', text: '', atClick: row => Promise.resolve(), show: row => return true时显示, disabled: row => return true时禁用 }
     * 点击事件 row参数 表示当前行数据, 需要返回Promise, 默认点击后会刷新table, resolve(false) 则不刷新
     */
    extraButtons: {
      type: Array,
      default() {
        return []
      }
    },
    /**
     * 头部的自定义按钮, 渲染的是element-ui的button, 支持包括style在内的以下属性:
     * {type: '', text: '', atClick: selected => Promise.resolve(), show: selected => return true时显示, disabled: selected => return true时禁用}
     * 点击事件 selected参数 表示选中行所组成的数组, 函数需要返回Promise, 默认点击后会刷新table, resolve(false) 则不刷新
     */
    headerButtons: {
      type: Array,
      default() {
        return []
      }
    },
    /**
     * 是否有新增按钮
     */
    hasNew: {
      type: Boolean,
      default: true
    },
    /**
     * 是否有动作按钮
     */
    hasAction: {
      type: Boolean,
      default: true
    },
    /**
     * 是否有动作按钮
     */
    hasUpload: {
      type: Boolean,
      default: true
    },
    /**
     * 是否有编辑按钮
     */
    hasEdit: {
      type: Boolean,
      default: true
    },
    /**
     * 是否有查看按钮
     */
    hasView: {
      type: Boolean,
      default: false
    },
    /**
     * table头部是否有删除按钮(该按钮要多选时才会出现)
     */
    hasDelete: {
      type: Boolean,
      default: true
    },
    /**
     * 新增按钮文案
     */
    newText: {
      type: String,
      default: function () {
        return 'Add'
      }
    },
    /**
     * 修改按钮文案
     */
    editText: {
      type: String,
      default: function () {
        return 'Modify'
      }
    },
    /**
     * 查看按钮文案
     */
    viewText: {
      type: String,
      default: function () {
        return 'View'
      }
    },
    /**
     * 删除按钮文案
     */
    deleteText: {
      type: String,
      default: function () {
        return 'Delete'
      }
    },
    /**
     * 删除提示语。接受要删除的数据（单个对象或数组）；返回字符串
     * @param {object|object[]} 要删除的数据 - 单个对象或数组
     * @return {string}
     */
    deleteMessage: {
      type: Function,
      default() {
        return 'Confirm' + this.deleteText + '?'
      }
    },
    /**
     * 某行数据是否可以删除, 返回true表示可以, 控制的是单选时单行的删除按钮
     */
    canDelete: {
      type: Function,
      default() {
        return true
      }
    },
    canEdit: {
      type: Function,
      default() {
        return true
      }
    },
    /**
     * 点击新增按钮时的方法, 当默认新增方法不满足需求时使用, 需要返回promise
     * 参数(data, row) data 是form表单的数据, row 是当前行的数据, 只有isTree为true时, 点击操作列的新增按钮才会有值
     */
    onNew: {
      type: Function,
      default(data) {
        console.log('onNew', data)
      }
    },
    /**
     * 点击修改按钮时的方法, 当默认修改方法不满足需求时使用, 需要返回promise
     * 参数(data, row) data 是form表单的数据, row 是当前行的数据
     */
    onEdit: {
      type: Function,
      default(row) {}
    },
    /**
     * 点击删除按钮时的方法, 当默认删除方法不满足需求时使用, 需要返回promise
     * 多选时, 参数为selected, 代表选中的行组成的数组; 非多选时参数为row, 代表单行的数据
     */
    onDelete: {
      type: Function,
      default(data) {
        // const ids = Array.isArray(data) ? data.map(v => v[this.id]).join(',') : data[this.id]
        // return this.$axios.delete(this.url + '/' + ids + '/', this.axiosConfig)
        console.log('onDelete', data)
      }
    },
    /**
     * crud 操作成功后会调用的函数，默认是 this.$message.success('操作成功')
     * 接受两个参数：
     * type，操作的类型，可能的值有 new | edit | delete；
     * data，操作的数据对象
     */
    onSuccess: {
      type: Function,
      default() {
        return this.$message.success('SuccessfulOperation')
      }
    },
    /**
     * 是否分页。如果不分页，则请求传参page=-1
     */
    hasPagination: {
      type: Boolean,
      default: true
    },
    /**
     * 分页组件的子组件布局，子组件名用逗号分隔，对应element-ui pagination的layout属性
     * @link https://element.eleme.cn/2.4/#/zh-CN/component/pagination
     */
    paginationLayout: {
      type: String,
      default: 'total, sizes, prev, pager, next, jumper'
    },
    /**
     * 分页组件的每页显示个数选择器的选项设置，对应element-ui pagination的page-sizes属性
     * @link https://element.eleme.cn/2.4/#/zh-CN/component/pagination
     */
    paginationSizes: {
      type: Array,
      default: () => [10, 20, 30, 40, 50]
    },
    pageSizeSelect: { type: Object, default: undefined },
    paginationPagerCount: {
      type: Number,
      default: 5
    },
    /**
     * 分页组件的每页显示个数选择器默认选项，对应element-ui pagination的page-size属性
     * @link https://element.eleme.cn/2.4/#/zh-CN/component/pagination
     */
    paginationSize: {
      type: Number,
      default: 10
    },
    /**
     * @deprecated
     * 不分页时的size的大小(建议接口约定，不分页时传参page=-1，故一般不会用到此属性)
     */
    noPaginationSize: {
      type: Number,
      default: 999
    },
    /**
     * 要渲染的数据是否是树形结构
     */
    isTree: {
      type: Boolean,
      default: false
    },
    /**
     * 树形结构相关: 子节点的字段名
     */
    treeChildKey: {
      type: String,
      default: 'children'
    },
    /**
     * 树形结构相关: 父节点的字段名
     */
    treeParentKey: {
      type: String,
      default: 'parentId'
    },
    /**
     * 树形结构相关: 父节点字段值的来源字段。
     * 新增/修改时会用到, 例如, 在id为2的节点新增子节点, 则子节点的parentId为2, 也即parentId的值来源于字段id, 故treeParentValue为id
     */
    treeParentValue: {
      type: String,
      default: 'id'
    },
    /**
     * 树形结构相关: 是否展开所有节点
     */
    expandAll: {
      type: Boolean,
      default: false
    },
    fillHeight: {
      type: Boolean,
      default: false
    },
    preparingColumns: Boolean,
    maxVisibleRows: {
      type: Number,
      default: Infinity
    },
    /**
     * element table 属性设置, 详情配置参考element-ui官网
     * @link https://element.eleme.cn/2.4/#/zh-CN/component/table#table-attributes
     */
    tableAttrs: {
      type: Object,
      default() {
        return {}
      }
    },
    /**
     * 操作列属性
     * @link https://element.eleme.cn/2.4/#/zh-CN/component/table#table-column-attributes
     */
    operationAttrs: {
      type: Object,
      default() {
        return { width: '', fixed: 'right' }
      }
    },
    /**
     * 新增弹窗的标题，默认为newText的值
     */
    dialogNewTitle: {
      type: String,
      default: ''
    },
    /**
     * 修改弹窗的标题，默认为editText的值
     */
    dialogEditTitle: {
      type: String,
      default: ''
    },
    /**
     * 查看弹窗的标题，默认为viewText的值
     */
    dialogViewTitle: {
      type: String,
      default: ''
    },
    /**
     * 弹窗表单, 用于新增与修改, 详情配置参考el-form-renderer
     * @link https://femessage.github.io/el-form-renderer/
     */
    form: {
      type: Array,
      default() {
        return []
      }
    },
    /**
     * 弹窗表单属性设置, 详情配置参考element-ui官网
     * @link https://element.eleme.cn/2.4/#/zh-CN/component/form#form-attributes
     */
    formAttrs: {
      type: Object,
      default() {
        return {}
      }
    },
    /**
     * 对话框属性设置, 详情配置参考element-ui官网
     * @link https://element.eleme.cn/2.4/#/zh-CN/component/dialog#attributes
     */
    dialogAttrs: {
      type: Object,
      default() {
        return {}
      }
    },
    /**
     * 同extraBody
     * @deprecated
     */
    extraParams: {
      type: Object,
      default() {
        return undefined
      }
    },
    /**
     * 新增/修改提交时，请求体带上额外的参数。
     */
    extraBody: {
      type: Object,
      default() {
        return undefined
      }
    },
    /**
     * 在新增/修改弹窗 点击确认时调用，返回Promise, 如果reject, 则不会发送新增/修改请求
     * 参数: (data, isNew) data为表单数据, isNew true 表示是新增弹窗, false 为 编辑弹窗
     */
    beforeConfirm: {
      type: Function,
      default() {
        return Promise.resolve()
      }
    },
    /**
     * 同extraQuery
     * @deprecated
     */
    customQuery: {
      type: Object,
      default() {
        return undefined
      }
    },
    /**
     * 向请求url添加的额外参数。
     * 可用.sync修饰，此时点击重置按钮后该参数也会被重置
     */
    extraQuery: {
      type: Object,
      default() {
        return {}
      }
    },
    /**
     * 是否开启使用url保存query参数的功能
     */
    saveQuery: {
      type: Boolean,
      default: true
    },
    /**
     * 操作栏按钮类型
     * `text` 为文本按钮, `button` 为普通按钮
     */
    operationButtonType: {
      type: String,
      default: 'text'
    },
    /**
     * 设置 `按钮` 大小
     * @see https://element.eleme.cn/#/zh-CN/component/button#bu-tong-chi-cun
     */
    buttonSize: {
      type: String,
      default: 'small'
    },
    /**
     * 设置axios的config参数
     */
    axiosConfig: {
      type: Object,
      default() {
        return {}
      }
    },
    /*
     * 设置默认对齐方式
     */
    defaultAlign: {
      type: String,
      default: 'center'
    },
    selectionAlign: {
      type: String,
      default: 'center'
    },
    selectionFixed: {
      type: [Boolean, String],
      default: false
    },
    selectionWidth: {
      type: [Number, String],
      default: 0
    },
    actionsColumnPosition: {
      type: String,
      default: 'end',
      validator: (value) => ['start', 'end'].includes(value)
    },
    paginationBackground: {
      type: Boolean,
      default: true
    },
    extraPaginationAttrs: {
      type: Object,
      default: () => {}
    },
    hasSelection: {
      type: Boolean,
      default: true
    },
    hasDetail: {
      type: Boolean,
      default: true
    },
    canSelect: {
      type: Function,
      default(row, index) {
        return true
      }
    },
    isRowSelected: Function,
    totalData: {
      type: Array,
      default: null
    }
  },
  data() {
    return {
      data: [],
      hoveredColumn: null,
      size: this.paginationSize || this.paginationSizes[0],
      page: defaultFirstPage,
      // https://github.com/ElemeFE/element/issues/1153
      total: null,
      tableLoading: false,
      loadFailed: false,
      listRequestId: 0,
      listAbortController: null,
      // 多选项的数组
      selected: [],

      // 要修改的那一行
      row: {},

      // 初始的extraQuery值, 重置查询时, 会用到
      // JSON.stringify是为了后面深拷贝作准备
      initExtraQuery: JSON.stringify(this.extraQuery || this.customQuery || {}),
      isSearchCollapse: false,
      showNoData: false,
      innerQuery: {}
    }
  },
  computed: {
    activeColumnFilters() {
      const values = {}
      if (!this.columnFilterQuery) return values
      for (const column of this.columns) {
        if (!column.filters?.length && !column.remoteFilter) continue
        const direct = this.columnFilterQuery[column.prop]
        const value = direct ?? this.columnFilterQuery[column.prop + '__in']
        if (column.multiLookup && value != null) {
          values[column.prop] = Array.isArray(value)
            ? value
            : direct == null || column.multiLookup === 'csv'
              ? String(value).split(',')
              : [value]
          continue
        }
        const selected = column.filters?.find(
          (item) => String(item.value).toLowerCase() === String(value).toLowerCase()
        )
        // An OR group has no single selected option. Keep the dropdown active
        // without marking its first value as the only match.
        values[column.prop] = value == null ? [] : [selected?.value ?? String(value)]
      }
      return values
    },
    selectedRowIds() {
      return new Set(this.selected.map((row) => row[this.id]))
    },
    showPagination() {
      return this.hasPagination && !this.isInitialLoad && this.total > 0
    },
    showSkeleton() {
      return this.preparingColumns || this.tableLoading
    },
    selectionColumnWidth() {
      return getSelectionColumnWidth(this)
    },
    isInitialLoad() {
      // Zero is a completed empty result. Keep its layout on the next request.
      return this.preparingColumns || this.total === null
    },
    loadingRowCount() {
      return Math.min(this.isInitialLoad ? 5 : this.data.length, this.maxVisibleRows)
    },
    tableSurfaceStyle() {
      if (!this.fillHeight && !this.showSkeleton) return undefined
      // Measure the header and rows separately even when they share one table.
      const { header, body, pagination } = this.contentHeights
      const headerHeight = this.tableAttrs.showHeader === false ? 0 : header || 39
      const rowHeight = 40
      const emptyBodyHeight = 96
      const style = {}
      if (this.showSkeleton) {
        style['--skeleton-header-height'] = this.preparingColumns ? '0px' : headerHeight + 'px'
        if (this.isInitialLoad) {
          style['--el-data-table-content-height'] =
            headerHeight + this.loadingRowCount * rowHeight + 2 + 'px'
          return style
        }
      }
      if (!this.fillHeight) return style
      const visibleRows = this.data.length
      // Cap only the scrollable body. The page size and footer stay independent.
      const rowsHeight = visibleRows
        ? Math.min(body || visibleRows * rowHeight, this.maxVisibleRows * rowHeight)
        : emptyBodyHeight
      const paginationHeight = this.showPagination ? pagination || 44 : 0
      const surfaceBorderHeight = 2 // 1px top and bottom borders.
      const surfaceContentHeight =
        headerHeight + rowsHeight + paginationHeight + surfaceBorderHeight
      style['--el-data-table-content-height'] = `${surfaceContentHeight}px`
      return style
    },
    displayColumns() {
      if (this.actionsColumnPosition !== 'start') {
        return this.columns
      }
      const actions = this.columns.find((column) => column.prop === 'actions')
      if (!actions) {
        return this.columns
      }
      return [actions, ...this.columns.filter((column) => column !== actions)]
    },
    tableModeKey() {
      // Element Plus updates keyed columns in place. Recreating the table for
      // visibility, order or pinning changes also recreates every cell.
      return [this.isTree ? 'tree' : 'table', this.hasSelection ? 'selection' : 'plain'].join('|')
    },
    paginationCurrentPage: {
      get() {
        return this.page
      },
      set(val) {
        this.handleCurrentChange(val)
      }
    },
    paginationPageSize: {
      get() {
        return this.size
      },
      set(val) {
        this.handleSizeChange(val)
      }
    },
    normalizedExtraPaginationAttrs() {
      const attrs = { ...(this.extraPaginationAttrs || {}) }
      if (!attrs.pagerCount && this.paginationWidth) {
        const pages = Math.ceil(this.total / this.paginationPageSize)
        const pager = fitPager(
          this.paginationWidth,
          this.paginationCurrentPage,
          pages,
          this.paginationTotalWidth
        )
        if (pager.pagerCount) {
          attrs.pagerCount = Math.max(this.paginationPagerCount, pager.pagerCount)
        }
        if (pager.class) attrs.class = [attrs.class, pager.class]
      }
      if ('small' in attrs) {
        if (attrs.small && !attrs.size) {
          attrs.size = 'small'
        }
        delete attrs.small
      }
      return attrs
    },
    effectivePaginationLayout() {
      return this.pageSizeSelect
        ? this.paginationLayout.replace(/\bsizes\b/, 'slot')
        : this.paginationLayout
    },
    pageSizeOptions() {
      const suffix = this.translateElement('el.pagination.pagesize')
      return this.paginationSizes.map((value) => ({ value, label: value + suffix }))
    },
    hasSelect() {
      return this.columns.length && this.columns[0].type === 'selection'
    },
    controlledSelection() {
      // The picker owns cross-page selection. Mirror only the current page in the table.
      return this.isRowSelected && this.data.filter(this.isRowSelected)
    },
    selectable() {
      if (this.hasSelect && this.columns[0].selectable) {
        return this.columns[0].selectable
      }
      return () => true
    },
    columnsAlign() {
      if (this.columns.some((col) => col.columns && col.columns.length)) {
        // 多级表头默认居中
        return 'center'
      } else {
        // 默认居中 //修改点
        return this.defaultAlign
      }
    },
    treeColumnIndex() {
      return this.hasSelect ? 1 : 0
    },
    treeControlColumn() {
      const column = this.columns[this.treeColumnIndex] || {}
      return { align: this.columnsAlign, ...column }
    },
    treeDataColumns() {
      const start = this.hasSelect ? 2 : 1
      return this.columns.slice(start)
    },
    treeLabelProp() {
      const column = this.columns[this.treeColumnIndex] || {}
      return column.prop
    },
    routerMode() {
      return this.$router ? this.$router.mode : 'hash'
    },
    hasSearchForm() {
      return this.searchForm.length || this.$slots.search
    },
    hasHeader() {
      return (
        this.hasNew ||
        (this.hasSelect && this.hasDelete) ||
        this.headerButtons.length ||
        this.canSearchCollapse ||
        this.$slots.header
      )
    },
    _extraBody() {
      return this.extraBody || this.extraParams || {}
    },
    _extraQuery() {
      return this.extraQuery || this.customQuery || {}
    },
    selectStrategy() {
      return getSelectStrategy(this)
    },
    rootAttrs() {
      const attrs = omitVueListeners(this.$attrs)
      delete attrs.class
      delete attrs.style
      return attrs
    },
    rootClass() {
      return [
        'el-data-table',
        {
          'el-data-table--fill-height': this.fillHeight,
          'el-data-table--pointer': this.pointerInteraction
        },
        this.$attrs.class
      ]
    },
    rootStyle() {
      return this.$attrs.style
    },
    iDialogNewTitle() {
      return this.dialogNewTitle || this.newText
    },
    iDialogEditTitle() {
      return this.dialogEditTitle || this.editText
    },
    iDialogViewTitle() {
      return this.dialogViewTitle || this.viewText
    },
    // 过滤会与内部选择策略冲突的事件，避免父组件只拿到当前页 selection
    forwardListeners() {
      const listeners = { ...pickVueListeners(this.$attrs) }
      delete listeners['selection-change']
      delete listeners['select']
      delete listeners['select-all']
      // Handle both the query and its preference in one sort-change handler.
      delete listeners['sort-change']
      // 外层如需监听 selection 变化，请监听本组件透出的 selection-change，
      // 该事件来自选择策略，已汇总跨页后的全量 selected
      return listeners
    },
    searchLocatedSlotKeys() {
      return getLocatedSlotKeys(this.$slots, 'search:')
    },
    collapseForm() {
      return this.searchForm.map((item) => {
        if ('collapsible' in item && !item.collapsible) {
          return item
        }

        const itemHidden = item.hidden || (() => false)
        return {
          ...item,
          hidden: (data) => {
            return this.isSearchCollapse || itemHidden(data)
          }
        }
      })
    },
    _searchForm() {
      return transformSearchImmediatelyItem(this.collapseForm, this)
    },
    lastPageNum() {
      // page
      const pageOffset = this.firstPage - defaultFirstPage
      const pageCount = Math.ceil(this.total / this.size)
      const lastPageNum = pageCount + pageOffset
      return lastPageNum
    }
  },
  watch: {
    controlledSelection: {
      flush: 'post',
      handler(rows) {
        if (!rows) return
        this.selected = rows
        this.selectStrategy.updateElTableSelection()
      }
    },
    paginationSize(size) {
      if (size === this.size) return
      this.size = size
      this.page = defaultFirstPage
    },
    sortPreference: {
      immediate: true,
      handler(sort) {
        if (sort === undefined) return
        this.setQuerySort(sort)
        this.$nextTick(this.syncSortIndicator)
      }
    },
    columns() {
      if (this.sortPreference) this.$nextTick(this.syncSortIndicator)
      // Element Plus defers its layout. Sync the table width before it can
      // measure pinned columns against the previous set of columns.
      if (this.tableAttrs.tableLayout === 'auto') {
        this.$nextTick(() => this.$refs.table?.doLayout())
      }
    },
    tableModeKey() {
      this.$nextTick(() => {
        this.selectStrategy.updateElTableSelection()
      })
    },
    url: {
      handler(val, oldVal) {
        const requestId = this.invalidateListRequest()
        if (!val) {
          this.tableLoading = false
          return
        }
        this.page = defaultFirstPage
        const resourceChanged = !oldVal || val.split(/[?#]/, 1)[0] !== oldVal.split(/[?#]/, 1)[0]
        // mounted处有updateForm的行为，所以至少在初始执行时要等到nextTick
        this.$nextTick(() => {
          if (requestId === this.listRequestId) {
            // A tree selection changes the displayed rows even when only the
            // query changes. Keep unrelated background updates silent.
            this.getList({ loading: resourceChanged || !!this.isTreeTableUrl?.(val) })
          }
        })
      },
      immediate: true
    },
    selected(val) {
      /**
       * 多选项发生变化
       * @property {array} rows - 已选中的行数据的数组
       */
      this.$emit('selection-change', val)
    },
    totalData(val) {
      if (val) {
        if (val.length !== this.total) this.page = defaultFirstPage
        this.total = val.length
        this.$nextTick(() => this.getList())
      }
    }
  },
  mounted() {
    if (this.saveQuery) {
      const query = queryUtil.get(location.href)
      if (query) {
        this.page = parseInt(query[this.pageKey])
        this.size = parseInt(query[this.pageSizeKey])
        // 恢复查询条件，但对 slot = search 无效
        if (this.$refs.searchForm) {
          delete query[this.pageKey]
          delete query[this.pageSizeKey]
          this.$refs.searchForm.updateForm(query)
        }
      }
    }
    if (this.totalData) {
      // Let the page's mounted hook apply its fill-height layout first.
      const requestId = this.listRequestId
      this.$nextTick(() => {
        if (requestId === this.listRequestId) {
          this.getList()
        }
      })
    }
  },
  created() {
    this.debouncedGetListFromRemote = _debounce(this.getListFromRemote, this.searchDelay)
  },
  beforeUnmount() {
    this._cancelColumnResize?.()
    this.clearColumnDivider()
    this.invalidateListRequest()
    // Element Plus 2.14 can queue several fixed-column measurements but cancels
    // only the last timer. Drop the pending widths before the header is detached.
    this.$refs.table?.$refs.tableHeaderRef?.saveIndexSelection?.clear()
  },
  methods: {
    isColumnDraggable,
    clearColumnDivider() {
      if (!this._dividerHeader || this._cancelColumnResize) return
      this._dividerHeader.removeAttribute('data-divider')
      this._dividerHeader = null
    },
    trackColumnDivider(event) {
      if (event.pointerType === 'touch' || event.buttons || this._cancelColumnResize) return
      const divider = getColumnDivider(event, this.$refs.table.$el)
      if (this._dividerHeader !== divider?.header) this.clearColumnDivider()
      if (!divider) return
      // Keep hover state off the reactive table model so moving the pointer never redraws rows.
      const { header, active } = divider
      const state = active ? 'active' : 'near'
      if (header.dataset.divider !== state) header.dataset.divider = state
      if (this._dividerHeader !== header) this._dividerHeader = header
    },
    getResizeHeader(event) {
      const table = this.$refs.table.$el
      const divider = getColumnDivider(event, table)
      if (divider?.active) return divider.header
      const last = event.target.closest('th.el-table__cell:last-child')
      if (
        last?.classList.contains('is-column-resizable-header') &&
        last.closest('.el-table') === table &&
        this.tableAttrs.allowDragLastColumn !== false &&
        !event.target.closest('button, .column-help-tip-icon, .el-table__column-filter-trigger') &&
        isColumnResizeEdge(event, last)
      ) {
        return last
      }
    },
    handleColumnEdgeDown(event) {
      if (event.button !== 0 || !event.isPrimary || this._cancelColumnResize) return
      const previousClickColumn = this._resizeClick?.columnId
      this._resizeClick = null
      const header = this.getResizeHeader(event)
      this.clearColumnDivider()
      if (!header) return
      const table = this.$refs.table
      const column = table.columns.find((item) => header.classList.contains(item.id))
      if (!column?.resizable) return
      // Own both sides of the edge before Element Plus or the column sorter takes it.
      event.stopPropagation()
      event.preventDefault()
      const { width: startWidth } = header.getBoundingClientRect()
      const originalWidth = column.width
      // Measure once per gesture. An already constrained pinned column must
      // not jump wider on a stationary click or double click.
      const minimum = Math.min(startWidth, getColumnMinWidth(header))
      const limit = Math.max(startWidth, getColumnWidthLimit(header))
      const preview = !this.tableAttrs.fit && getColumnWidthPreview(header, startWidth)
      const widthAt = (e) =>
        Math.min(limit, Math.max(minimum, Math.round(startWidth + e.clientX - event.clientX)))
      let frame
      let width = startWidth
      let moved = false
      const applyWidth = (value) => {
        if (value === column.width) return
        column.width = value
        table.doLayout()
      }
      const move = (e) => {
        if (e.pointerId !== event.pointerId) return
        // If the mouse was released outside the window, keep the last drag
        // position instead of following the pointer back into the page.
        if (e.pointerType === 'mouse' && !(e.buttons & 1)) {
          finish(e)
          return
        }
        moved ||= Math.abs(e.clientX - event.clientX) >= 1
        width = widthAt(e)
        if (frame) return
        frame = requestAnimationFrame(() => {
          frame = null
          if (preview) preview(width)
          else applyWidth(width)
        })
      }
      const finish = (e) => {
        if (e?.pointerId != null && e.pointerId !== event.pointerId) return
        cancelAnimationFrame(frame)
        window.removeEventListener('pointermove', move, true)
        window.removeEventListener('pointerup', finish, true)
        window.removeEventListener('pointercancel', finish, true)
        window.removeEventListener('blur', finish)
        this._cancelColumnResize = null
        delete table.$el.dataset.resizingColumn
        this.clearColumnDivider()
        const released = e?.type === 'pointerup'
        const finalWidth = released ? widthAt(e) : e?.type === 'pointermove' ? width : startWidth
        const changed = Math.abs(finalWidth - startWidth) >= 1
        // A fast drag can also generate a dblclick. Only two stationary clicks may auto-fit.
        const clicked = released && !moved && !changed
        this._resizeClick = {
          columnId: clicked ? column.id : null,
          allowAutoFit: clicked && previousClickColumn === column.id
        }
        // The pointer can be released before the pending preview frame runs.
        if (preview) preview(changed ? finalWidth : startWidth)
        if (!changed) {
          if (!preview) applyWidth(originalWidth)
          return
        }
        applyWidth(finalWidth)
        this.$emit('header-dragend', finalWidth, startWidth, column, e)
      }
      header.setPointerCapture(event.pointerId)
      this._cancelColumnResize = finish
      this._dividerHeader = header
      header.dataset.divider = 'active'
      table.$el.dataset.resizingColumn = column.id
      // Losing capture can precede pointerup. The release may target another
      // cell, so follow the same pointer at the window until up or cancel.
      window.addEventListener('pointermove', move, true)
      window.addEventListener('pointerup', finish, true)
      window.addEventListener('pointercancel', finish, true)
      window.addEventListener('blur', finish)
    },
    handleTableClick(event) {
      // Keep select-all visible, but don't let it select the rows behind the skeleton.
      if (this.showSkeleton && event.target.closest('th.el-table-column--selection')) {
        event.preventDefault()
        event.stopPropagation()
        return
      }
      if (this._resizeClick && event.detail) {
        event.stopPropagation()
        if (event.type === 'click' || !this._resizeClick.allowAutoFit) return
      }
      if (event.type === 'click') {
        // Element Plus also sorts or opens filters on a click anywhere in the th.
        // Leave the actual buttons, help icon and selection checkbox interactive.
        const header = event.target.closest('th.el-table__cell')
        if (
          header?.querySelector('.column-header-label') &&
          header.closest('.el-table') === this.$refs.table.$el &&
          !event.target.closest('button, .column-help-tip-icon, .el-table__column-filter-trigger')
        ) {
          event.stopPropagation()
        }
        return
      }
      const header = this.getResizeHeader(event)
      if (!header) return
      const table = this.$refs.table
      const column = table.columns.find((item) => header.classList.contains(item.id))
      if (
        !column?.resizable ||
        column.property === 'actions' ||
        ['selection', 'expand', 'index'].includes(column.type) ||
        !header.querySelector('.column-header-content')
      ) {
        return
      }

      event.stopPropagation()

      const previousWidth = header.getBoundingClientRect().width
      const width = getColumnFitWidth(header, column.id)
      column.width = width
      table.doLayout()
      this.$emit('column-auto-fit', width, previousWidth, column)
    },
    invalidateListRequest() {
      this.debouncedGetListFromRemote?.cancel()
      this.listAbortController?.abort()
      this.listAbortController = null
      return ++this.listRequestId
    },
    hasComponentFormatter(col) {
      return col.formatter && typeof col.formatter !== 'function'
    },
    getFormatterComponent(col) {
      return markRaw(toRaw(col.formatter))
    },
    getCellProps(col, row, index) {
      return {
        col,
        row,
        cellValue: row[col.prop],
        'onUpdate:cellValue': (value) => {
          row[col.prop] = value
        },
        index: (this.page - 1) * this.size + index,
        reload: this.getList,
        tableData: this.data,
        url: this.url
      }
    },
    hasCellActions(col) {
      if (col.cellActions !== undefined) return !!col.cellActions
      // These formatters own their buttons and the editor's input state.
      if (
        this.isActionColumn(col) ||
        col.formatter?.handlesCellActions ||
        col.formatterArgs?.shadow
      ) {
        return false
      }
      if (/(?:^|_)id$/.test(col.prop)) {
        return !col.type && (!col.formatter || col.formatter.name === 'DetailFormatter')
      }
      return (
        copyableFields.has(col.prop) ||
        /(?:^|[._])name$/.test(col.prop) ||
        (col.prop === 'automation' && col.formatter?.name === 'DetailFormatter') ||
        col.label === this.$t('Name')
      )
    },
    getColumnFormatter(col) {
      const format = typeof col.formatter === 'function' ? col.formatter : null
      if (!this.hasCellActions(col)) return format
      return (row, column, value, index) => {
        const options =
          typeof col.cellActions === 'function'
            ? col.cellActions({ row, col, cellValue: value })
            : col.cellActions
        const content = () => {
          if (format) return format(row, column, value, index)
          if (!this.hasComponentFormatter(col)) return value
          return h(this.getFormatterComponent(col), this.getCellProps(col, row, index))
        }
        if (!col.formatter && value == null) return '-'
        if (options === false || (!options && (value === '' || value === '-'))) return content()
        // Some detail links derive the displayed name from another field on the row.
        if (
          !options &&
          value == null &&
          !col.formatterArgs?.getTitle &&
          col.label !== this.$t('Name')
        ) {
          return content()
        }
        return h(CellActions, { key: row.id, ...(options ?? { copy: true }) }, { default: content })
      }
    },
    hasColumnMenu(col) {
      // Local filter methods still belong to Element Plus. ListTable owns
      // the selected value and the query for server-side filters.
      return !!(
        this.columnFilterQuery &&
        (col.filters?.length ||
          col.remoteFilter ||
          (col.prop === 'labels' && this.columnLabelFilter?.enabled)) &&
        typeof col.filterMethod !== 'function'
      )
    },
    isActionColumn(col) {
      return (
        col.prop === 'actions' || col.actionColumn || toRaw(col.formatter) === DeleteActionFormatter
      )
    },
    getColumnBindProps(col) {
      // 排除 formatter，因为组件类型的 formatter 不应该传递给 el-table-column 的 formatter prop
      // 函数类型的 formatter 已经通过 :formatter 显式传递了
      // 但是我们需要保留 formatter 在 v-bind 中，以便 template slot 可以访问到
      // 所以这里不排除 formatter，而是在 el-data-table-column 中处理
      const {
        helpTip,
        hideHeaderLabel,
        actionColumn,
        cellActions,
        actionsMenuOnly,
        remoteFilter,
        multiLookup,
        pinOriginalFixed,
        pinState,
        ...columnProps
      } = col
      const props = { align: this.columnsAlign, ...columnProps }
      if (this.isActionColumn(col) && !hideHeaderLabel) {
        props.className = [props.className, 'action-column'].filter(Boolean).join(' ')
        props.headerAlign = 'center'
      }
      if (pinState?.pinned) {
        props.className = [props.className, 'is-pinned-column'].filter(Boolean).join(' ')
      }
      // Put the drag marker on the header itself; older browsers cannot match :has().
      const resizable =
        this.tableAttrs.border &&
        col.resizable !== false &&
        col.prop !== 'actions' &&
        !['selection', 'expand', 'index'].includes(col.type)
      props.labelClassName = [
        props.labelClassName,
        isColumnDraggable(col) && 'is-column-draggable-header',
        resizable && 'is-column-resizable-header'
      ]
        .filter(Boolean)
        .join(' ')
      if (col.type === 'index' && !props.index) {
        props.index = (index) => (this.page - 1) * this.size + index + 1
      }
      return props
    },
    getQuery() {
      // 构造query对象
      let query = {}
      let formValue = {}
      if (this.$refs.searchForm) {
        formValue = this.$refs.searchForm.getFormValue()
        Object.assign(query, formValue)
      }
      Object.assign(query, this._extraQuery)
      Object.assign(query, this.innerQuery)
      query[this.pageSizeKey] = this.hasPagination ? this.size : this.noPaginationSize

      // 根据偏移值计算接口正确的页数
      const pageOffset = this.firstPage - defaultFirstPage
      query[this.pageKey] = this.hasPagination ? this.page + pageOffset : -1

      // 无效值过滤，注意0是有效值
      query = queryUtil.normalizeQuery(query, this.searchFields)

      if (this.transformQuery) {
        query = this.transformQuery(query)
      }
      return query
    },
    getPageData() {
      return this.data
    },
    async gotoNextPage() {
      if (!this.hasNextPage()) {
        return false
      }
      this.page += 1
      await this.getList({ loading: true })
    },
    hasNextPage() {
      return this.page < this.lastPageNum
    },
    getList({ loading = true, debounce = false } = {}) {
      // Invalidate immediately, including while the next search is debounced.
      const requestId = this.invalidateListRequest()
      if (this.fillHeight && loading) {
        // A new page/filter starts at the first row, not the previous page's
        // scroll position. Background refreshes keep the reading position.
        this.$refs.table?.setScrollTop(0)
      }
      const { url } = this
      if (this.totalData) {
        const data = this.getListFromStaticData({ loading: true })
        // Element Plus clears the visible checkboxes when a local page replaces its rows.
        if (this.persistSelection && this.selected.length) {
          this.$nextTick(() => {
            if (requestId === this.listRequestId) this.selectStrategy.updateElTableSelection()
          })
        }
        return data
      }
      if (url) {
        // Invalidate the previous result as soon as the query is scheduled,
        // including the debounce window before the request is sent.
        this.$emit('list-request')
        // Show the same placeholder through the debounce and network phases.
        if (debounce) this.tableLoading = loading
        const options = { loading, requestId }
        return debounce ? this.debouncedGetListFromRemote(options) : this.getListFromRemote(options)
      }
      this.tableLoading = false
      // this.$log.debug("last page is: ", this.lastPageNum)
    },
    filterTotalData() {
      return filterStaticRows(this.totalData, this.getQuery(), this.searchFields)
    },
    getListFromStaticData({ loading = true } = {}) {
      if (loading) {
        this.tableLoading = true
      }
      // 静态数据(totalData)模式下总数即数据长度。必须在此设置,
      // 因为 totalData 的 watcher 仅在其"变化"时才更新 total,而初次挂载
      // (totalData 创建时已就位、不再变化)不会触发,导致分页显示"共 0 条"。
      const totalData = this.filterTotalData()
      this.total = totalData.length
      if (!this.hasPagination) {
        this.data = totalData
        this.tableLoading = false
        if (this.isTree) {
          this.data = this.tree2Array(this.data, this.expandAll)
        }
        return this.data
      }
      // page
      const pageOffset = this.firstPage - defaultFirstPage
      const page = this.page === 0 ? 1 : this.page
      const start = (page + pageOffset - 1) * this.size
      const end = (page + pageOffset) * this.size
      this.$log.debug(`page: ${page}, size: ${this.size}, start: ${start}, end: ${end}`)
      this.data = totalData.slice(start, end)
      this.tableLoading = false
      this.data = this.tree2Array(this.data, this.expandAll)
      return this.data
    },
    /**
     * 手动刷新列表数据，选项的默认值为: { loading: true }
     * @public
     * @param {object} options 方法选项
     */
    getListFromRemote({ loading = true, requestId = this.invalidateListRequest() } = {}) {
      const { url } = this
      if (!url || requestId !== this.listRequestId) {
        return
      }

      const query = this.getQuery()
      let formValue = {}
      if (this.$refs.searchForm) {
        formValue = this.$refs.searchForm.getFormValue()
        Object.assign(query, formValue)
      }
      for (const key of Object.keys(query)) {
        if (query[key] === '' || query[key] === null || query[key] === undefined) {
          delete query[key]
        }
      }
      const queryStr = (url.indexOf('?') > -1 ? '&' : '?') + queryUtil.stringify(query, '=', '&')

      // 请求开始
      this.tableLoading = loading

      // 存储query记录, 便于后面恢复
      if (this.saveQuery) {
        // 存储的page是table的页码，无需偏移
        query[this.pageKey] = this.page
        const newUrl = queryUtil.set(location.href, query, this.routerMode)
        history.replaceState(history.state, 'el-data-table search', newUrl)
      }

      const request = this.request || ((requestUrl, config) => this.$axios.get(requestUrl, config))
      const controller = new AbortController()
      this.listAbortController = controller
      const signal = this.axiosConfig?.signal
        ? AbortSignal.any([controller.signal, this.axiosConfig.signal])
        : controller.signal
      return Promise.resolve()
        .then(() => request(url + queryStr, { ...this.axiosConfig, signal }))
        .then(({ data: resp }) => {
          if (requestId !== this.listRequestId || controller.signal.aborted) {
            return
          }
          let data = []

          // 不分页
          if (!this.hasPagination) {
            data = _get(resp, this.dataPath) || _get(resp, noPaginationDataPath) || []
            this.total = data.length
          } else {
            data = _get(resp, this.dataPath) || []
            // 获取不到值得时候返回 undefined, el-pagination 接收一个 null 或者 undefined 会导致没数据但是下一页可点击
            this.total = _get(resp, this.totalPath) || 0
          }

          this.loadFailed = false
          this.data = data

          // 树形结构逻辑
          if (this.isTree) {
            this.data = this.tree2Array(data, this.expandAll)
          }

          this.showNoData =
            this.$slots['no-data'] &&
            this.total === 0 &&
            (_isEmpty(formValue) || _values(formValue).every(isFalsey))

          this.tableLoading = false
          /**
           * 请求返回, 数据更新后触发
           * @property {object} data - table的数据
           * @property {object} resp - 请求返回的完整response
           */
          this.$emit('data-update', data, resp)

          // 开启persistSelection时，需要同步selected状态到el-table中
          this.$nextTick(() => {
            if (requestId === this.listRequestId) {
              this.selectStrategy?.updateElTableSelection()
            }
          })
        })
        .catch((err) => {
          if (requestId !== this.listRequestId) {
            return
          }
          if (signal.aborted) {
            this.tableLoading = false
            return
          }
          if (this.loadErrorMessage) {
            this.loadFailed = true
            this.showNoData = false
            this.data = []
          }
          this.total = 0
          this.tableLoading = false
          /**
           * 请求数据失败，返回err对象
           * @event error
           */
          this.$emit('error', err)
        })
        .finally(() => {
          if (this.listAbortController === controller) {
            this.listAbortController = null
          }
        })
    },
    search(attrs, reset) {
      // 重置搜索结果到第一页
      this.page = defaultFirstPage
      if (reset) {
        const { sort, direction } = this.innerQuery
        const ordering = this.preserveSortOnSearch && sort ? { sort, direction } : {}
        this.innerQuery = merge(ordering, attrs)
      } else {
        this.innerQuery = merge(this.innerQuery, attrs)
      }
      this.selected.splice(0, this.selected.length)
      return this.getList({ debounce: true })
    },
    searchDate(attrs) {
      // 重置搜索结果到第一页
      this.page = defaultFirstPage
      this.innerQuery = merge(this.innerQuery, attrs)
      return this.getList()
    },

    /**
     * 重置查询，相当于点击「重置」按钮
     *
     * @public
     */
    resetSearch() {
      // reset后, form里的值会变成 undefined, 在下一次查询会赋值给query
      this.$refs.searchForm.resetFields()
      this.page = defaultFirstPage

      // 重置
      if (this.saveQuery) {
        const newUrl = queryUtil.clear(location.href)
        history.replaceState(history.state, '', newUrl)
      }

      /**
       * 按下重置按钮后触发
       */
      this.$emit('reset')

      this.$emit('update:customQuery', JSON.parse(this.initExtraQuery))
      this.$emit('update:extraQuery', JSON.parse(this.initExtraQuery))

      this.$nextTick(() => {
        this.getList()
      })
    },
    handleSizeChange(val) {
      this.$emit('update:page-size', val)
      this.$emit('sizeChange', val)
      if (this.size === val) return
      this.page = defaultFirstPage
      this.size = val
      this.getList()
    },
    handleCurrentChange(val) {
      if (this.page === val) return
      this.$emit('update:current-page', val)
      this.page = val
      this.getList()
    },
    handleSelectAll(selection, selectable = () => true) {
      this.tableLoading = true
      try {
        this.selectStrategy.onSelectAll(selection, selectable)
      } finally {
        this.tableLoading = false
      }
    },
    /**
     * 切换某一行的选中状态，如果使用了第二个参数，则是设置这一行选中与否
     *
     * @public
     * @param {object} row - 要更新的数据行
     * @param {boolean} isSelected - 是否被勾选
     */
    toggleRowSelection(row, isSelected) {
      return this.selectStrategy.toggleRowSelection(row, isSelected)
    },
    /**
     * 清空多选项
     *
     * @public
     */
    clearSelection() {
      return this.selectStrategy?.clearSelection()
    },
    // 弹窗相关
    // 除非树形结构在操作列点击新增, 否则 row 是 MouseEvent
    onDefaultNew(row) {
      // 屏蔽默认New方法
      this.onNew()
    },
    onDefaultView(row) {
      this.row = row
      this.$refs.dialog.show(dialogModes.view, row)
    },
    onDefaultEdit(row) {
      this.row = row
      this.onEdit(row)
    },
    async onConfirm(isNew, formValue, done) {
      const data = {
        ...formValue,
        ...this._extraBody
      }

      if (this.isTree) {
        data[this.treeParentKey] = isNew
          ? this.row[this.treeParentValue]
          : this.row[this.treeParentKey]
      }

      try {
        await this.beforeConfirm(data, isNew)
        if (isNew) {
          await this.onNew(data, this.row)
        } else {
          await this.onEdit(data, this.row)
        }
        this.getList()
        this.onSuccess(isNew ? 'new' : 'edit', data)
        done()
      } catch (e) {
        // 出错则不关闭dialog
        done(false)
      }
    },
    /**
     * 完整的删除方法，流程如下：
     * 1. 弹出二次确认弹窗（使用 deleteMessage）；
     * 2. 执行 onDelete，过程中确认按钮保持 loading；
     * 3. 失败则报错误信息、弹窗不关闭；
     * 4. 成功则报成功信息、弹窗关闭、重新请求数据、并校正页码（详见 correctPage）；
     * @public
     * @param {object|object[]} - 要删除的数据对象或数组
     */
    onDefaultDelete(data) {
      this.$confirm(this.deleteMessage(data), this.$t('Info'), {
        type: 'warning',
        confirmButtonClass: 'el-button--danger',
        beforeClose: async (action, instance, done) => {
          if (action !== 'confirm') return done()

          instance.confirmButtonLoading = true

          try {
            await this.onDelete(data)
            done()
            this.onSuccess('delete', data)

            this.correctPage()
            this.getList()
          } catch (error) {
            console.warn(error.message)
            throw error
          } finally {
            instance.confirmButtonLoading = false
          }
        }
      }).catch(() => {
        /* 取消*/
      })
    },

    /**
     * 判断是否返回上一页
     * @public
     */
    correctPage(deleteCount = 1) {
      if (this.hasSelect) {
        deleteCount = this.selected.length
        this.clearSelection()
      }
      const remain = this.data.length - deleteCount
      const lastPage = Math.ceil(this.total / this.size)
      if (remain === 0 && this.page === lastPage && this.page > defaultFirstPage) {
        this.page--
      }
    },

    // 树形table相关
    // https://github.com/PanJiaChen/vue-element-admin/tree/master/@/components/TreeTable
    tree2Array(data, expandAll, parent = null, level = null) {
      let tmp = []
      data.forEach((record) => {
        if (record._expanded === undefined) {
          record._expanded = expandAll
        }
        let _level = 0
        if (level !== undefined && level !== null) {
          _level = level + 1
        }
        record._level = _level
        // 如果有父元素
        if (parent) {
          Object.defineProperty(record, 'parent', {
            value: parent,
            enumerable: false
          })
        }
        tmp.push(record)

        if (record[this.treeChildKey] && record[this.treeChildKey].length > 0) {
          const children = this.tree2Array(record[this.treeChildKey], expandAll, record, _level)
          tmp = tmp.concat(children)
        }
      })
      return tmp
    },
    rowClassName(...args) {
      let rcn = this.tableAttrs.rowClassName || this.tableAttrs['row-class-name'] || ''
      if (typeof rcn === 'function') rcn = rcn(...args)
      if (this.isTree) rcn += ' ' + this.showRow(...args)
      const row = args[0].row
      const isSelected =
        row[this.id] == null ? this.selected.includes(row) : this.selectedRowIds.has(row[this.id])
      if (isSelected) rcn += ' selected-row'
      return rcn
    },
    showRow({ row }) {
      const show = !row.parent || (row.parent._expanded && row.parent._show)
      row._show = show
      return show ? 'row-show' : 'row-hide'
    },
    // 切换下级是否展开
    toggleExpanded(trIndex) {
      const record = this.data[trIndex]
      record._expanded = !record._expanded
    },
    // 图标显示
    iconShow(index, record) {
      //      return index ===0 && record.children && record.children.length > 0;
      return record[this.treeChildKey] && record[this.treeChildKey].length > 0
    },
    setQuerySort(sort) {
      if (sort?.order) {
        this.innerQuery.sort = sort.prop
        this.innerQuery.direction = sort.order
      } else {
        delete this.innerQuery.sort
        delete this.innerQuery.direction
      }
    },
    syncSortIndicator() {
      const table = this.$refs.table
      if (!table) return
      const sort = this.sortPreference
      if (!sort) {
        table.clearSort()
        return
      }
      const column = table.columns.find((col) => col.property === sort.prop)
      if (column && column.order !== sort.order) {
        // Element Plus's initialization mode updates the arrow without emitting
        // another sort-change and requesting the same page twice.
        table.store.commit('sort', { ...sort, init: true })
      }
    },
    onSortChange(sort) {
      this.setQuerySort(sort)
      this.$emit('sort-change', sort)
      this.getList()
    }
  }
}
</script>
<style lang="scss" scoped>
// 自定义样式
@use './index';

.el-data-table {
  $color-blue: #2196f3;
  $space-width: 18px;

  .ms-tree-space {
    position: relative;
    top: 1px;
    display: inline-block;
    font-style: normal;
    font-weight: 400;
    line-height: 1;
    width: $space-width;
    height: 14px;

    &::before {
      content: '';
    }
  }

  .tree-ctrl {
    position: relative;
    cursor: pointer;
    color: $color-blue;
  }

  // Clip the outer label only. Double-click column fitting measures the full inner group.
  .column-header-label {
    display: inline-flex;
    align-items: center;
    min-width: 0;
    overflow: hidden;
  }

  .column-header-content {
    display: inline-flex;
    vertical-align: middle;
    align-items: center;
  }

  .column-help-tip-icon {
    margin-inline-start: 4px;
    cursor: help;
  }

  .column-resize-handle {
    position: absolute;
    inset-block: 0;
    display: none;
    width: 8px;
    cursor: col-resize;
    touch-action: none;

    &.is-start {
      left: 0;
    }

    &.is-end {
      right: 0;
    }
  }

  :deep(.el-table__body-header th:last-child) .last-column-resize {
    display: block;
  }

  // The next header scrolls underneath the pinned edge, so it cannot own
  // the right half of this handle. Anchor both halves to the sticky header.
  :deep(th.is-pinned-column.is-last-column.is-column-resizable-header > .cell) {
    position: static;
  }

  :deep(th.is-pinned-column.is-last-column.is-column-resizable-header:not(:last-child))
    .column-resize-handle.is-end {
    display: block;
    right: -8px;
    width: 16px;
    z-index: 1;
  }

  @media (max-width: 991px), (any-pointer: coarse) {
    // Anchor both halves to the full header, leaving the label free to scroll.
    :deep(th.is-column-resizable-header > .cell),
    :deep(th.is-column-resizable-header + th > .cell) {
      position: static;
    }

    :deep(th.is-column-resizable-header:not(:last-child)) .column-resize-handle.is-end,
    :deep(th.is-column-resizable-header + th) .column-resize-handle.is-start {
      display: block;
      width: 11px;
      z-index: 1;
    }
  }

  :deep(.el-table--scrollable-y .el-table__body-header th:last-child) {
    .last-column-resize {
      right: var(--list-table-scrollbar-size);
    }

    .column-pin-button {
      margin-inline-end: var(--list-table-scrollbar-size);
    }
  }

  .column-pin-button {
    appearance: none;
    display: inline-flex;
    order: 3;
    align-items: center;
    justify-content: center;
    vertical-align: middle;
    height: 22px;
    padding: 0;
    font-size: 15px;
    line-height: 1;
    border: 0;
    border-radius: 4px;
    color: var(--el-text-color-placeholder);
    background: transparent;
    cursor: pointer;
    transition:
      opacity 0.15s ease,
      background-color 0.15s ease;

    svg {
      display: block;
      pointer-events: none;
    }

    @media (hover: hover) {
      &:hover {
        background-color: var(--page-heading-hover-bg);
      }
    }
  }

  :deep(th .cell) {
    position: relative;
  }

  // Element Plus appends the sort and filter controls after the header slot.
  :deep(th.el-table__cell > .cell:has(> .column-header-label)) {
    display: flex;
    align-items: center;
    overflow: hidden;
  }

  :deep(th.is-center > .cell) {
    justify-content: center;
  }

  :deep(th.is-right > .cell) {
    justify-content: flex-end;
  }

  // Element Plus adds sorting after our slot. CSS order puts the arrow first.
  // Include the extra 4px in the label measurement, regardless of the first icon.
  :deep(
    .column-header-label:has(
        ~ :is(.caret-wrapper, .el-table__column-filter-trigger, .column-pin-button)
      )
      .column-header-content
  ) {
    padding-inline-end: 4px;
  }

  :deep(
    .column-header-label ~ :is(.caret-wrapper, .el-table__column-filter-trigger, .column-pin-button)
  ) {
    flex: none;
    width: 24px;
    margin-inline-start: 4px;
  }

  :deep(.column-header-label ~ .caret-wrapper) {
    order: 1;
  }

  :deep(.column-header-label ~ .el-table__column-filter-trigger) {
    order: 2;
  }

  @media (hover: hover) and (pointer: fine) {
    // Keep active sorting, filtering and pinning visible outside the hovered column.
    :deep(
      th:not(:hover, .ascending, .descending)
        .column-header-label:not(.is-column-hovered)
        ~ .caret-wrapper:not(:focus-visible)
    ),
    :deep(
      th:not(:hover)
        .column-header-label:not(.is-column-hovered)
        ~ :is(.el-table__column-filter-trigger, .column-pin-button):not(
          .is-pinned,
          .is-filtered,
          .highlight > .el-table__column-filter-trigger,
          :focus-visible,
          [aria-expanded='true']
        )
    ) {
      opacity: 0;
      pointer-events: none;
    }
  }

  @media (hover: none) and (pointer: coarse) {
    // Keep the touch controls and select-all checkbox on the preview baseline.
    :deep(th.el-table__cell:has(.column-pin-button)) {
      padding-block: 5px;
    }

    .column-pin-button {
      min-width: 28px;
      height: 28px;
      padding: 0;
      opacity: 0.55;

      &:not(.is-pinned),
      &:not(.is-pinned):hover {
        color: var(--el-text-color-placeholder);
      }

      &:not(.is-pinned):active {
        color: var(--el-color-primary);
        background: var(--el-color-primary-light-9);
      }

      &.is-pinned {
        opacity: 1;
      }
    }
  }

  @media (max-width: 991px) {
    .column-pin-button {
      display: none;
    }
  }

  @keyframes treeTableShow {
    from {
      opacity: 0;
    }

    to {
      opacity: 1;
    }
  }

  .row-show {
    animation: treeTableShow 1s;
  }

  .row-hide {
    display: none;
  }
}
</style>
