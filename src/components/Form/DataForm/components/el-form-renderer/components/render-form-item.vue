<template>
  <el-form-item
    ref="formItem"
    v-bind="data.attrs"
    v-if="_show"
    v-show="!collapsed"
    :class="[
      classes,
      {
        'form-item--dependent': data.dependentLayout,
        'is-required': typeof data.required === 'function' ? data.required(value) : data.required,
        'checkbox-inline-help':
          rawComponent === 'el-checkbox' && (helpText || data.helpTextFormatter)
      }
    ]"
    :label="data.label"
    :prop="itemProp"
    :rules="_show && Array.isArray(data.rules) ? data.rules : []"
    :error="errorText"
  >
    <template v-if="data.label" #label>
      <span :title="data.helpTip || data.helpTipComponent ? undefined : data.label">
        {{ data.label }}
        <component
          :is="data.helpTipComponent || 'el-tooltip'"
          v-if="data.helpTip"
          :show-after="500"
          :tabindex="-1"
          :placement="data.helpTipComponent ? 'bottom-start' : 'right'"
          :popper-class="data.helpTipComponent ? '' : 'help-tips'"
        >
          <template #content>
            <div v-sanitize="data.helpTip" class="help-tip-content" />
          </template>
          <i class="fa fa-question-circle-o help-tip-icon" />
        </component>
      </span>
      <slot name="label-append" />
    </template>
    <template v-if="readonly && hasReadonlyContent">
      <div
        v-if="data.type === 'input'"
        :style="componentProps.type === 'textarea' ? { padding: '10px 0', lineHeight: 1.5 } : ''"
      >
        {{ itemValue }}
      </div>
      <div v-else-if="data.type === 'select'">
        {{ multipleValue }}
      </div>
    </template>
    <component
      v-bind="componentProps"
      :is="rawComponent"
      v-else-if="!waitingForExpansion"
      :disabled="disabled || componentProps.disabled || readonly"
      :model-value="itemValue"
      :value="valueProp"
      v-on="listeners"
    >
      <template v-for="opt in options" :key="opt.value">
        <el-option v-bind="opt" v-if="data.type === 'select'" />
        <el-checkbox-button
          v-bind="opt"
          v-else-if="data.type === 'checkbox-group' && data.style === 'button'"
          :label="'value' in opt ? opt.value : opt.label"
        >
          {{ opt.label }}
        </el-checkbox-button>

        <el-checkbox
          v-bind="opt"
          v-else-if="data.type === 'checkbox-group' && data.style !== 'button'"
          :label="'value' in opt ? opt.value : opt.label"
        >
          {{ opt.label }}
          <el-tooltip v-if="opt.tip" :content="opt.tip" :show-after="500" placement="top">
            <el-icon><Warning /></el-icon>
          </el-tooltip>
          <span v-if="data.helpText">{{ data.helpText }}</span>
        </el-checkbox>
        <!-- radio 使用 value 属性来表示选中值 -->
        <!-- FYI: radio 的 value 属性可以在没有 radio-group 时用来关联到同一个 v-model -->
        <el-radio
          v-bind="opt"
          v-else-if="data.type === 'radio-group'"
          :value="'value' in opt ? opt.value : opt.label"
        >
          {{ opt.label }}
          <el-tooltip v-if="opt.tip" :content="opt.tip" :show-after="500" placement="top">
            <el-icon><Warning /></el-icon>
          </el-tooltip>
        </el-radio>
      </template>
    </component>
    <div v-if="choiceHelpText" :class="data.type" class="help-block" aria-live="polite">
      <span>{{ choiceHelpText }}</span>
    </div>
    <div v-else-if="hasHelpText" :class="data.type" class="help-block">
      <el-alert
        v-if="helpText.startsWith('!')"
        :closable="false"
        class="help-warning"
        show-icon
        type="info"
      >
        <span v-sanitize="helpText.replace(/^!/, '')" />
      </el-alert>
      <slot v-else name="help-text" :text="helpText">
        <span v-sanitize="helpText" />
      </slot>
    </div>
    <div v-if="data.helpTextFormatter" class="help-block">
      <RenderHelpTextSafe :render-content="data.helpTextFormatter" />
    </div>
  </el-form-item>
</template>
<script>
import { fromPairs as _frompairs } from 'lodash-es'
import { get as _get } from 'lodash-es'
import { includes as _includes } from 'lodash-es'
import { toPairs as _topairs } from 'lodash-es'
import { markRaw, toRaw, inject } from 'vue'
import { FORM_RENDERER_KEY } from '../context'
import getEnableWhenStatus from '../util/enable-when'
import { noop } from '../util/utils'

function isDomEvent(value) {
  // Business values can also have a target field; only unwrap native events.
  return typeof Event !== 'undefined' && value instanceof Event
}

function ruleTriggersOnChange(rule) {
  if (!rule) return false
  const { trigger } = rule
  if (!trigger) return true
  return Array.isArray(trigger) ? trigger.includes('change') : trigger === 'change'
}

function validator(data) {
  if (!data) {
    throw new Error('data must be an Object.')
  } else if (!data.id) {
    throw new Error('`id` is unvalidated.')
  } else if (!data.type && !data.component) {
    throw new Error('`type` and `component` cannot both be null.')
  }
}

export default {
  components: {
    RenderHelpTextSafe: {
      props: {
        renderContent: {
          type: Function,
          required: true
        }
      },
      render() {
        return this.renderContent()
      }
    }
  },
  props: {
    collapsed: Boolean,
    // eslint-disable-next-line vue/require-default-prop
    data: Object,
    serverErrors: {
      type: Object,
      default: () => ({})
    },
    prop: {
      type: String,
      default: ''
    },
    // eslint-disable-next-line vue/require-prop-types,vue/require-default-prop
    itemValue: {},
    // eslint-disable-next-line vue/require-default-prop
    value: Object,
    disabled: Boolean,
    readonly: Boolean,
    // eslint-disable-next-line vue/require-default-prop
    options: Array
  },
  emits: ['updateValue'],
  setup() {
    // Inject form renderer context to replace $parent chain access
    const formRendererContext = inject(FORM_RENDERER_KEY, {
      updateForm: null,
      setOptions: null,
      getElForm: null,
      getFormValue: null
    })
    return { formRendererContext }
  },
  data() {
    return {
      propsInner: {},
      waitingForExpansion: this.data?.deferUntilExpanded && this.collapsed
    }
  },
  created() {
    // Only defer the control. Keep the form item registered for validation and errors.
    if (this.waitingForExpansion) {
      this.$watch(
        'collapsed',
        () => {
          this.waitingForExpansion = false
        },
        { once: true }
      )
    }
  },
  computed: {
    hasChangeTrigger() {
      return Array.isArray(this.data?.rules) && this.data.rules.some(ruleTriggersOnChange)
    },
    choiceHelpText() {
      const text =
        this.itemValue == null || this.itemValue === ''
          ? this.data.emptyChoiceHelpText
          : this.data.choiceHelpText?.[this.itemValue]
      return typeof text === 'string' ? text : ''
    },
    hasHelpText() {
      return !!this.helpText
    },
    helpText() {
      return typeof this.data.helpText === 'string' ? this.data.helpText : ''
    },
    itemProp() {
      return this.prop || this.data.id
    },
    rawComponent() {
      const comp = this.data.component || `el-${this.data.type}`
      return typeof comp === 'string' ? comp : markRaw(toRaw(comp))
    },
    valueProp() {
      if (this.data.type === 'checkbox') {
        return undefined
      }
      return this.itemValue
    },
    componentProps() {
      const props = { ...this.data.el, ...this.propsInner }
      if (this.isNestedServerError || this.data.passServerErrors) {
        props.errors = this.serverError
      }
      return props
    },
    hasReadonlyContent: ({ data: { type } }) => _includes(['input', 'select'], type),
    hiddenStatus: ({ data: { hidden = () => false }, data, value }) => hidden(value, data),
    enableWhenStatus: ({ data: { enableWhen }, value }) => getEnableWhenStatus(enableWhen, value),
    // 是否显示
    _show() {
      return !this.hiddenStatus && this.enableWhenStatus
    },
    classes() {
      return 'el-form-item-' + this.data.prop + ' ' + (this.data.attrs?.class || '')
    },
    serverError() {
      return this.serverErrors ? this.serverErrors[this.data.prop] : ''
    },
    isNestedServerError() {
      return (
        this.data.type === 'nested-field' &&
        this.serverError &&
        typeof this.serverError === 'object' &&
        !Array.isArray(this.serverError)
      )
    },
    unmatchedNestedServerError() {
      if (!this.isNestedServerError) {
        return null
      }
      const visibleChildProps = new Set(
        (this.data.el?.fields || [])
          .filter((field) => {
            const hidden =
              typeof field.hidden === 'function'
                ? field.hidden(this.itemValue, field)
                : field.hidden
            return !hidden && getEnableWhenStatus(field.enableWhen, this.itemValue)
          })
          .map((field) => field.prop)
      )
      const unmatched = Object.entries(this.serverError).filter(
        ([name]) => !visibleChildProps.has(name)
      )
      return unmatched.length > 0 ? Object.fromEntries(unmatched) : null
    },
    errorText() {
      const fromAttrs = this.data?.attrs?.error
      if (fromAttrs) {
        return fromAttrs
      }
      if (this.data.passServerErrors) {
        return ''
      }
      if (typeof this.serverError === 'string') {
        return this.serverError
      }
      if (this.serverError == null) {
        return ''
      }
      // NestedField renders object errors beside its child inputs. Other custom fields
      // retain the previous object-string fallback so no server feedback is lost.
      if (this.isNestedServerError) {
        return this.unmatchedNestedServerError
          ? JSON.stringify(this.unmatchedNestedServerError)
          : ''
      }
      return JSON.stringify(this.serverError)
    },
    listeners() {
      const {
        data: {
          id,
          atChange = noop,
          on = {},
          on: { input: originOnInput = noop, change: originOnChange = noop } = {},
          trim = true
        }
      } = this
      // updateForm 由父组件 el-form-renderer 在 mounted 阶段才注入到共享 context 中，
      // 而子组件的 mounted 先于父组件执行，若在此处解构 updateForm 会捕获到初始的 null，
      // 且 context 为普通对象（非响应式），后续赋值不会让本 computed 重新求值。
      // 因此必须在事件触发时（调用时）再从 context 读取，保证拿到已注入的函数。
      const getUpdateForm = () => this.formRendererContext.updateForm
      return {
        ..._frompairs(
          _topairs(on).map(([eName, handler]) => [
            eName,
            (...args) => handler(args, getUpdateForm())
          ])
        ),
        // 手动更新表单数据
        input: (value, ...rest) => {
          if (this.data.type === 'checkbox-group' && isDomEvent(value)) {
            return
          }
          this.handleValueUpdate({
            id,
            value,
            rest,
            atChange,
            originInput: originOnInput,
            updateForm: getUpdateForm()
          })
        },
        'update:model-value': (value, ...rest) => {
          this.handleValueUpdate({
            id,
            value,
            rest,
            atChange,
            originInput: originOnInput,
            updateForm: getUpdateForm()
          })
        },
        'update:modelValue': (value, ...rest) => {
          this.handleValueUpdate({
            id,
            value,
            rest,
            atChange,
            originInput: originOnInput,
            updateForm: getUpdateForm()
          })
        },
        change: (value, ...rest) => {
          value = this.normalizeEmittedValue(value)
          if (typeof value === 'string' && trim) value = value.trim()
          this.$emit('updateValue', { id, value })
          originOnChange([value, ...rest], getUpdateForm())

          this.triggerValidate(id)
        }
      }
    },

    multipleValue: ({ data, itemValue, options = [] }) => {
      const multipleSelectValue =
        _get(data, 'el.multiple') && Array.isArray(itemValue) ? itemValue : [itemValue]
      return multipleSelectValue
        .map((val) => (options.find((op) => op.value === val) || {}).label)
        .join()
    }
  },
  watch: {
    data: validator,
    /**
     * 这里其实用 remote 处理了两件事。有机会是可以拆分的
     * 1. 基本用法，配置 url 后即可从远程获取某个 prop 注入到组件
     * 2. 针对 select、checkbox-group & radio-group 组件，会直接将 resp 作为 options 处理；label & value 也是直接为这个场景而生的
     */
    'data.remote': {
      handler(v, oldV) {
        if (!v) return
        if (oldV) {
          if (v.url === oldV.url || v.request === oldV.request) return
        }
        const isOptionsCase =
          ['select', 'checkbox-group', 'radio-group'].indexOf(this.data.type) > -1
        const {
          url,
          request = () => this.$axios.get(url).then((resp) => resp.data),
          prop = 'options', // 默认处理 el-cascader 的情况
          dataPath = '',
          onResponse = (resp) => {
            if (dataPath) resp = _get(resp, dataPath)
            if (isOptionsCase) {
              return resp.map((item) => ({
                label: item[label],
                value: item[value]
              }))
            } else {
              return resp
            }
          },
          onError = (error) => console.error(error.message),
          label = 'label',
          value = 'value'
        } = v
        Promise.resolve(request())
          .then(onResponse, onError)
          .then((resp) => {
            if (isOptionsCase) {
              this.formRendererContext?.setOptions?.(this.itemProp, resp)
            } else {
              this.propsInner = { [prop]: resp }
            }
          })
      },
      immediate: true
    }
  },
  methods: {
    normalizeEmittedValue(value) {
      if (isDomEvent(value) && value.target) {
        if (this.data.type === 'checkbox' && 'checked' in value.target) {
          return value.target.checked
        }
        if ('value' in value.target) {
          return value.target.value
        }
      }
      return value
    },
    handleValueUpdate({ id, value, rest = [], atChange = noop, originInput = noop, updateForm }) {
      value = this.normalizeEmittedValue(value)
      this.$emit('updateValue', { id, value })
      // 更新表单时调用
      atChange(id, value)
      originInput([value, ...rest], updateForm)

      this.triggerValidate(id)
    },
    triggerValidate(id) {
      if (!this.hasChangeTrigger) return

      /**
       * 使用注入的 formRendererContext 获取 ElForm 实例
       * 替代原来的 $parent 链式访问
       */
      const elForm = this.formRendererContext?.getElForm?.()
      const prop = this.itemProp || id

      this.$nextTick(() => {
        const formItem = this.$refs?.formItem || elForm?.getField?.(prop)
        if (formItem?.validate) {
          formItem.validate('change', () => {})
        } else {
          elForm?.validateField?.(prop, () => {})
        }
      })
    }
  }
}
</script>
<style lang="scss" scoped>
.help-tips {
  opacity: 0.8;
  line-height: 2;
  width: 300px;
}

.help-block {
  > span {
    white-space: pre-line;
  }

  :deep(.el-alert__icon) {
    font-size: 16px;
  }
}

/*
 * 表单内提示用的 el-alert（.help-warning）字号/图标/内间距与页面级 alert 统一：
 * 文字 12px、图标 16px，避免表单内提示比页面 alert 偏大或间距不一致。
 */
.help-block :deep(.help-warning) {
  padding: 8px 12px;

  .el-alert__icon,
  .el-alert__icon.is-big {
    width: 16px;
    height: 16px;
    font-size: 16px;
  }

  .el-alert__title,
  .el-alert__content,
  .el-alert__content span,
  .el-alert__content p {
    font-size: 12px !important;
    line-height: 1.5;
  }
}

.help-tip-icon {
  &:hover {
    cursor: pointer;
  }
}

.help-tip-content {
  white-space: pre-wrap;
  word-wrap: break-word;
}
</style>
