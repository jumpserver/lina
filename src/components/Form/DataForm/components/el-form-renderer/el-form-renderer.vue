<template>
  <el-form v-bind="$attrs" ref="elForm" :model="value" class="el-form-renderer" @submit.prevent>
    <template v-for="block in renderBlocks" :key="block.id">
      <slot v-if="block.group" :name="`section:${block.group.id}`" />
      <render-form-section :group="block.group">
        <template v-if="block.group" #header>
          <slot :name="`id:${block.group.id}`" />
        </template>
        <template v-for="item in block.items" :key="item.id">
          <slot v-if="!isHidden(item) && item.id !== block.group?.id" :name="`id:${item.id}`" />
          <component
            :is="item.type === GROUP ? 'render-form-group' : 'render-form-item'"
            :collapsed="collapsedFields.includes(item.id)"
            :data="item"
            :server-errors="serverErrors"
            :disabled="disabled || item.disabled"
            :item-value="value[item.id]"
            :options="options[item.id]"
            :readonly="readonly || item.readonly"
            :value="value"
            @update-value="updateValue"
          />
          <slot v-if="!isHidden(item)" :name="`$id:${item.id}`" />
        </template>
      </render-form-section>
    </template>
    <slot />
  </el-form>
</template>
<script>
import { cloneDeep as _clonedeep } from 'lodash-es'
import { isEqual as _isequal } from 'lodash-es'
import { set as _set } from 'lodash-es'
import { markRaw, provide } from 'vue'
import { FORM_RENDERER_KEY } from './context'
import RenderFormGroup from './components/render-form-group.vue'
import RenderFormItem from './components/render-form-item.vue'
import RenderFormSection from './components/render-form-section.vue'
import transformContent from './util/transform-content'
import {
  collect,
  correctValue,
  mergeValue,
  transformInputValue,
  transformOutputValue
} from './util/utils'

const GROUP = 'group'

export { FORM_RENDERER_KEY }
export default {
  name: 'ElFormRenderer',
  components: {
    RenderFormItem: markRaw(RenderFormItem),
    RenderFormSection: markRaw(RenderFormSection),
    RenderFormGroup: markRaw(RenderFormGroup)
  },
  props: {
    collapsedFields: {
      type: Array,
      default: () => []
    },
    fieldGroups: {
      type: Array,
      default: () => []
    },
    content: {
      type: Array,
      required: true
    },
    serverErrors: {
      type: Object,
      default: () => ({})
    },
    disabled: {
      type: Boolean,
      default: false
    },
    readonly: {
      type: Boolean,
      default: false
    },
    /**
     * v-model 的值。传入后会优先使用
     */
    form: {
      type: Object,
      default: undefined
    }
  },
  emits: ['input', 'update:form'],
  setup() {
    // Provide form renderer context to child components
    // This replaces $parent chain access
    const formRendererContext = {
      updateForm: null,
      setOptions: null,
      getElForm: null,
      getFormValue: null
    }
    provide(FORM_RENDERER_KEY, formRendererContext)
    return { formRendererContext }
  },
  data() {
    return {
      GROUP,
      /**
       * inputFormat 让整个输入机制复杂了很多。value 有以下输入路径:
       * 1. 传入的 form => inputFormat 处理
       * 2. updateForm => inputFormat 处理
       * 3. 但 content 中的 default 没法经过 inputFormat 处理，因为 inputFormat 要接受整个 value 作为参数
       * 4. 组件内部更新 value，不需要走 inputFormat
       */
      value: {}, // 表单数据对象
      options: {},
      initValue: null
    }
  },
  computed: {
    // 用于兼容数据操作
    innerContent: ({ content }) => transformContent(content),
    renderBlocks() {
      // Visual sections only: keep innerContent and API values flat.
      const groupsByField = new Map(
        this.fieldGroups.flatMap((group) => group.fields.map((id) => [id, group]))
      )
      const blocks = []
      this.innerContent.forEach((item) => {
        const group = groupsByField.get(item.id)
        const previous = blocks.at(-1)
        if (group && previous?.group?.id === group.id) {
          previous.items.push(item)
        } else {
          blocks.push({
            id: group ? `group:${group.id}` : `field:${item.id}`,
            group,
            items: [item]
          })
        }
      })
      return blocks
    }
  },
  watch: {
    form: {
      handler(v, oldV) {
        if (!v || _isequal(v, oldV)) return
        this.setValueFromModel()
      },
      immediate: true,
      deep: true
    },
    innerContent: {
      handler(v) {
        this.options = collect(v, 'options')
        this.setValueFromModel()
        this.initValue = _clonedeep(this.value)
      },
      immediate: true
    },
    value: {
      handler(v, oldV) {
        if (!v || _isequal(v, oldV)) return
        this.$emit('input', transformOutputValue(v, this.innerContent))
        this.$emit('update:form', transformOutputValue(v, this.innerContent))
      }
      // deep: true, // 应该是没有必要的
    }
  },
  mounted() {
    // Populate the provided context with actual methods
    this.formRendererContext.updateForm = this.updateForm
    this.formRendererContext.setOptions = this.setOptions
    this.formRendererContext.getElForm = () => this.$refs.elForm
    this.formRendererContext.getFormValue = this.getFormValue

    /**
     * 与 element 相同，在 mounted 阶段存储 initValue
     * @see https://github.com/ElemeFE/element/blob/6ec5f8e900ff698cf30e9479d692784af836a108/packages/form/src/form-item.vue#L304
     */
    this.initValue = _clonedeep(this.value)
    this.$nextTick(() => {
      // proxy
      const methods = this.$refs.elForm.$options.methods || {}

      Object.keys(methods).forEach((item) => {
        if (item in this) return
        this[item] = this.$refs.elForm[item]
      })
      /**
       * 有些组件会 created 阶段更新初始值为合法值，这会触发 validate。目前已知的情况有：
       * - el-select 开启 multiple 时，会更新初始值 undefined 为 []
       * @hack
       */
      this.clearValidate()
    })
  },
  methods: {
    validate(...args) {
      const result = this.$refs.elForm?.validate?.(...args)
      if (result && typeof result.then === 'function') {
        return result
          .then((value) => value)
          .catch((error) => {
            throw error
          })
      }
      return result
    },
    validateField(...args) {
      return this.$refs.elForm?.validateField?.(...args)
    },
    scrollToField(...args) {
      return this.$refs.elForm?.scrollToField?.(...args)
    },
    /**
     * 重置表单为初始值
     *
     * @public
     */
    resetFields() {
      /**
       * 之所以不用 el-form 的 resetFields 机制，有以下原因：
       * - el-form 的 resetFields 无视 el-form-renderer 的自定义组件
       * - el-form 的 resetFields 不会触发 input & change 事件，无法监听
       * - bug1: https://github.com/FEMessage/el-data-table/issues/176#issuecomment-587280825
       * - bug2:
       *   0. 建议先在监听器 watch.value 里 // debug(v.name, oldV.name)
       *   1. 打开 basic 示例
       *   2. 在 label 为 name 的输入框里输入 1，此时 log：'1' ''
       *   3. 点击 reset 按钮，此时 log 两条数据： '1' '1', '' ''
       *   4. 因为 _isequal(v, oldV)，所以没有触发 v-model 更新
       */
      this.value = _clonedeep(this.initValue)
      this.$nextTick(this.clearValidate)
    },
    setValueFromModel() {
      if (!this.innerContent.length) return
      /**
       * 没使用 v-model 时才从 default 采集数据
       * default 值没法考虑 inputFormat
       * 参考 value-format.md 的案例。那种情况下，default 该传什么？
       */
      const newValue = this.form
        ? transformInputValue(this.form, this.innerContent)
        : collect(this.innerContent, 'default')
      correctValue(newValue, this.innerContent)
      if (!_isequal(this.value, newValue)) this.value = newValue
    },
    /**
     * 更新表单数据
     * @param  {String} options.id 表单ID
     * @param  {All} options.value 表单数据
     */
    updateValue({ id, value }) {
      this.value = { ...this.value, [id]: value }
    },
    /**
     * @return {object} key is item's id, value is item's value
     * @public
     */
    getFormValue() {
      return transformOutputValue(this.value, this.innerContent)
    },
    getInitialFormValue() {
      return transformOutputValue(_clonedeep(this.initValue || {}), this.innerContent)
    },
    /**
     * update form values
     * @param {object} newValue - key is item's id, value is the new value
     * @public
     */
    updateForm(newValue) {
      newValue = transformInputValue(newValue, this.innerContent)
      // 先拷再合：mergeValue 会就地改对象。若先改 this.value 再浅拷，
      // value watch 的 old/new 内容相同，_.isEqual 为 true，不会向外 emit。
      // 隐藏的 *_params 正是走这条路径，结果改密参数进不了提交 payload。
      const next = { ...this.value }
      mergeValue(next, newValue, this.innerContent)
      this.value = next
    },
    /**
     * update select options
     * @param {string} id<br>
     * @param {array} options
     * @public
     */
    setOptions(id, options) {
      _set(this.options, id, options)
      this.options = { ...this.options } // 设置之前不存在的 options 时需要重新设置响应式更新
    },
    isHidden(item) {
      if (!item.el || !item.el['hiddenGroup']) {
        return false
      }
      if (item.hidden === true) {
        return true
      }
      if (typeof item.hidden === 'function') {
        return item.hidden(this.value)
      }
      return false
    },
    clearValidate() {
      return this.$refs.elForm?.clearValidate?.()
    }
  }
}
</script>
