<template>
  <ActionPanel
    :icon="icon"
    :title="title"
    :type="type"
    :count="objectCount"
    :pending="selectionCount"
    class="relation-panel the-box"
  >
    <div class="relation-editor">
      <Select2
        v-bind="select2"
        ref="select2"
        v-model="select2.value"
        :aria-label="title"
        :disabled="iDisabled || submitLoading"
        show-select-all
      />
      <el-button
        :disabled="iDisabled || !selectionCount"
        :loading="submitLoading"
        :aria-label="[$t('Add'), title].join(' · ')"
        plain
        type="primary"
        @click="addObjects"
        >{{ $t('Add') }}</el-button
      >
    </div>
    <table v-if="$slots.default" class="CardTable">
      <thead class="CardTable__sr-only">
        <tr>
          <th scope="col">{{ title }}</th>
          <th scope="col">{{ $t('Action') }}</th>
        </tr>
      </thead>
      <tbody>
        <slot />
      </tbody>
    </table>
    <ul v-if="showHasObjects && iHasObjects.length" class="relation-items">
      <li v-for="obj of iHasObjects" :key="obj.value" class="relation-item">
        <span class="relation-name" v-button-tooltip.verbatim="String(obj.label)">{{
          obj.label
        }}</span>
        <el-button
          :disabled="iDisabled"
          v-button-tooltip="$t('Remove')"
          :aria-label="[$t('Remove'), obj.label].join(' · ')"
          class="relation-remove-button table-action-btn"
          size="small"
          plain
          @click="removeObject(obj)"
        >
          <svg-icon icon-class="action-minus" />
        </el-button>
      </li>
    </ul>
    <el-button
      v-if="params.hasMore && showHasMore"
      class="relation-more"
      :loading="loading"
      text
      @click="loadMore"
    >
      {{ $t('More') }} <el-icon><ArrowDown /></el-icon>
    </el-button>
  </ActionPanel>
</template>

<script>
import { createSourceIdCache } from '@/api/common'
import Select2 from '@/components/Form/FormFields/Select2.vue'
import ActionPanel from '../ActionPanel.vue'
import { mapGetters } from 'vuex'
import * as _ from 'lodash-es'

export default {
  name: 'RelationCard',
  components: {
    Select2,
    ActionPanel
  },
  props: {
    title: {
      type: String,
      default: ''
    },
    icon: {
      type: String,
      default: 'nav-link'
    },
    type: {
      type: String,
      default: 'primary'
    },
    // 地址，发送给select2的，查询所有的objects, 和select2 ajax一样
    objectsAjax: {
      type: Object,
      default: () => ({})
    },
    objects: {
      type: [Array, null],
      default: null
    },
    // 已选择的objects Id, 会转换成select2的value, 作为默认选择项, 和objectsAjax类似
    hasObjectsId: {
      type: Array,
      default: () => []
    },
    hasObjects: {
      type: Array,
      default: () => []
    },
    showHasObjects: {
      type: Boolean,
      default: true
    },
    value: {
      type: [Array, Number, String],
      default: () => []
    },
    disabled: {
      type: [Boolean, Function],
      default: null
    },
    showHasMore: {
      type: Boolean,
      default: true
    },
    performDelete: {
      type: Function,
      default: (obj, that) => {}
    },
    allowCreate: {
      type: Boolean,
      default: false
    },
    select2Config: {
      type: Object,
      default: () => {}
    },
    onDeleteSuccess: {
      type: Function,
      default(obj, that) {
        // 从 hasObjects 中移除这个object
        const theRemoveIndex = that.iHasObjects.findIndex((v) => v.value === obj.value)
        that.iHasObjects.splice(theRemoveIndex, 1)

        // 从 disabled values 中移除这个 value
        while (that.select2.disabledValues.indexOf(obj.value) !== -1) {
          const i = that.select2.disabledValues.indexOf(obj.value)
          that.$log.debug('disabled values remove index: ', i)
          that.select2.disabledValues.splice(i, 1)
        }

        that.$message.success(that.$t('RemoveSuccessMsg'))
      }
    },
    onDeleteFail: {
      type: Function,
      default(error, that) {
        let msg = ''
        const data = error.response.data
        for (const item of Object.keys(data)) {
          const value = data[item]
          if (value instanceof Array) {
            msg = value.join(',')
          } else {
            msg = value
          }
        }
        that.$message.error(msg)
      }
    },
    performAdd: {
      type: Function,
      default: (objects, that) => {}
    },
    showAddAll: {
      type: Boolean,
      default: false
    },
    onAddSuccess: {
      type: Function,
      default(objects, that) {
        that.$log.debug('Select value', that.select2.value)
        const oldValues = that.iHasObjects.map((item) => item.value)
        that.iHasObjects = [
          ...that.iHasObjects,
          ...objects.filter((item) => !oldValues.includes(item.value))
        ]
        that.$message.success(that.$t('AddSuccessMsg'))
        that.$refs.select2.refresh()
        that.$emit('addSuccess')
      }
    },
    getHasObjects: {
      type: Function,
      default: null // (objectIds) => {}
    }
  },
  data() {
    return {
      iHasObjects: this.normalizeObjects(this.hasObjects),
      totalHasObjectsLength: 0,
      submitLoading: false,
      loading: false,
      selectAllDisabled: false,
      params: {
        page: 1,
        hasMore: false,
        pageSize: 10
      },
      select2: {
        ajax: this.objectsAjax,
        options: this.objects,
        value: this.value,
        disabled: this.disabled,
        disabledValues: [],
        allowCreate: this.allowCreate,
        ...this.select2Config
      }
    }
  },
  computed: {
    ...mapGetters(['currentOrgIsRoot']),
    iAjax() {
      return this.$refs.select2.iAjax
    },
    safeMakeParams() {
      return this.$refs.select2.safeMakeParams
    },
    hasObjectLeftLength() {
      return this.totalHasObjectsLength - this.iHasObjects.length
    },
    objectCount() {
      if (!this.showHasObjects || this.params.hasMore) return null
      return this.iHasObjects.length || null
    },
    selectionCount() {
      const value = this.select2.value
      if (Array.isArray(value)) return value.length
      return value != null && value !== '' ? 1 : 0
    },
    iDisabled() {
      if (this.disabled !== null) {
        return typeof this.disabled === 'function' ? this.disabled() : this.disabled
      }
      return this.currentOrgIsRoot
    }
  },
  watch: {
    hasObjectsId(iNew, iOld) {
      this.$log.debug('hasObject id change')
      this.select2.disabledValues = this.normalizeObjects(iNew)
    },
    iHasObjects(iNew, iOld) {
      const newValues = this.normalizeObjects(iNew).map((v) => v.value)
      const oldValues = this.normalizeObjects(iOld).map((v) => v.value)
      const addValues = _.difference(newValues, oldValues)
      const removeValues = _.difference(oldValues, newValues)
      this.$log.debug('hasObjects change, add ', addValues, 'remove ', removeValues)
      let disabledValues = this.select2.disabledValues
      if (removeValues.length > 0) {
        disabledValues = disabledValues.filter((v) => {
          return removeValues.indexOf(v) === -1
        })
      }
      if (addValues.length > 0) {
        disabledValues = [...disabledValues, ...addValues]
      }
      this.select2.disabledValues = disabledValues
    }
  },
  mounted() {
    if (this.hasObjectsId && this.hasObjectsId.length !== 0) {
      setTimeout(() => {
        this.getHasObjectsByIds()
      }, 50)
    }
  },
  methods: {
    normalizeObjects(value) {
      return Array.isArray(value) ? value : []
    },
    async loadMore() {
      if (this.loading) {
        return
      }
      if (!this.params.hasMore) {
        return
      }
      this.params.page = this.params.page ? this.params.page + 1 : 1
      try {
        this.loading = true
        await this.loadHasObjects()
      } finally {
        this.loading = false
      }
    },
    async loadHasObjects() {
      this.$log.debug('Start loadHasObject: ', this.params)
      const params = this.safeMakeParams(this.params)
      let data = await this.$axios.get(this.iAjax.url, {
        params: params,
        validateStatus: (status) => {
          if (status === 403) {
            return 200
          }
          return status
        }
      })
      data = this.iAjax.processResults.bind(this)(data)
      if (data.results) {
        data.results.forEach((v) => {
          if (!this.iHasObjects.find((item) => item.value === v.value)) {
            this.iHasObjects.push(v)
          }
        })
      }
      // 如果还有其它页，继续获取, 如果没有就停止
      this.params.hasMore = !!data.pagination
      this.totalHasObjectsLength = data.total
    },
    async getHasObjectsByIds() {
      if (!this.$refs.select2 || !this.iAjax || !this.safeMakeParams) {
        return
      }
      this.select2.disabledValues = this.normalizeObjects(this.hasObjectsId)

      if (this.getHasObjects) {
        this.getHasObjects(this.hasObjectsId).then((data) => {
          this.iHasObjects = this.normalizeObjects(data)
        })
      } else {
        const resp = await createSourceIdCache(this.hasObjectsId)
        this.params.spm = resp.spm
        await this.loadHasObjects()
      }
    },
    removeObject(obj) {
      this.performDelete(obj, this)
        .then(() => {
          this.onDeleteSuccess(obj, this)
        })
        .catch((error) => {
          this.onDeleteFail(error, this)
        })
    },
    async addObjects() {
      if (this.submitLoading || this.iDisabled) return
      const objects = this.getSelectedObjects()
      if (!objects.length) return
      this.submitLoading = true
      try {
        await this.performAdd(objects, this)
        this.onAddSuccess(objects, this)
        this.clearSelection()
      } finally {
        this.submitLoading = false
      }
    },
    clearSelection() {
      const select2 = this.$refs.select2
      this.select2.value = select2?.multiple === false ? '' : []
      select2?.clearSelected()
    },
    getSelectedObjects() {
      const select2 = this.$refs.select2
      const selectedOptions = select2?.getSelectedOptions?.() || []
      if (selectedOptions.length > 0) {
        return selectedOptions.map((item) => ({
          label: item.label,
          value: item.value
        }))
      }

      let values = this.select2.value
      if (!Array.isArray(values)) {
        values = values === undefined || values === null || values === '' ? [] : [values]
      }
      const options = select2?.iOptions || []
      const labelsByValue = new Map(options.map((item) => [item.value, item.label]))
      return values.map((value) => ({
        label: labelsByValue.get(value) || value,
        value
      }))
    },
    async selectAll() {
      this.selectAllDisabled = true
      this.disabled = true
      await this.$refs.select2.selectAll()
      this.selectAllDisabled = false
      this.disabled = false
    }
  }
}
</script>

<style lang="scss" scoped>
.CardTable {
  width: 100%;
  table-layout: fixed;
}

.CardTable :deep(td) {
  padding: 6px 0;
}

.CardTable__sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}

.relation-items {
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
  max-height: 210px;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.relation-item {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 34px;
  font-size: 13px;
  color: var(--el-text-color-regular);

  + .relation-item {
    border-top: 1px solid var(--el-border-color-lighter);
  }
}

.relation-name {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  line-height: 1.45;
}

.relation-item .relation-remove-button {
  font-size: 14px;
  flex: none;
  width: 24px;
  height: 24px;
  padding: 0;
}

.relation-more {
  margin-top: 6px;
}
</style>
