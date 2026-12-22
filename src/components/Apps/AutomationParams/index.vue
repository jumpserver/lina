<template>
  <div>
    <div>
      <el-button :disabled="isDisabled" size="small" type="primary" @click="onOpenDialog">
        {{ $tc('Setting') }}
      </el-button>
    </div>
    <Dialog
      v-if="visible"
      v-model:visible="visible"
      :destroy-on-close="true"
      :show-cancel="false"
      :show-confirm="false"
      :title="title"
      width="860px"
    >
      <AutoDataForm
        v-bind="config"
        ref="autoDataForm"
        :form="form"
        class="data-form"
        @submit="onSubmit"
      />
    </Dialog>
  </div>
</template>

<script>
import i18n from '@/i18n/i18n'
import { getActionMeta } from '@/api/common'
import Dialog from '../../Dialog'
import AutoDataForm from '../../Form/AutoDataForm'
import * as _ from 'lodash-es'

function normalizeParams(value) {
  // AutoDataForm fills nested defaults in place. Keep them local until the dialog is saved.
  return value && typeof value === 'object' && !Array.isArray(value) ? _.cloneDeep(value) : {}
}

function inheritedParams(method) {
  return method?.style?.merge_platform_params ? Object.keys(method.children || {}) : []
}

export default {
  componentName: 'AutomationParams',
  components: {
    Dialog,
    AutoDataForm
  },
  inheritAttrs: false,
  emits: ['input'],
  props: {
    value: {
      type: [Object, Boolean],
      default: () => ({}),
      validator: (value) => value !== true
    },
    title: {
      type: String,
      default: () => i18n.t('PushParams')
    },
    assets: {
      type: Array,
      default: () => []
    },
    nodes: {
      type: Array,
      default: () => []
    },
    platforms: {
      type: Array,
      default: () => []
    },
    method: {
      type: String,
      default: ''
    },
    url: {
      type: String,
      default: `/api/v1/assets/platform-automation-methods/`
    }
  },
  data() {
    const vm = this
    return {
      remoteMeta: {},
      visible: false,
      isDisabled: true,
      form: normalizeParams(this.value),
      config: {
        url: this.url,
        hasSaveContinue: false,
        hasButtons: true,
        method: 'get',
        fields: [],
        fieldsMeta: {}
      },
      onFieldChangeHandler: _.debounce(vm.handleFieldChange, 1000)
    }
  },
  computed: {
    refForm() {
      return this.$refs.autoDataForm
    }
  },
  watch: {
    value: {
      handler(value) {
        this.form = normalizeParams(value)
      },
      deep: true
    },
    nodes: {
      handler() {
        this.onFieldChangeHandler()
      },
      deep: true
    },
    assets: {
      handler() {
        this.onFieldChangeHandler()
      },
      deep: true
    },
    platforms: {
      handler() {
        this.onFieldChangeHandler()
      },
      deep: true
    }
  },
  async mounted() {
    await this.getUrlMeta()
    await this.handleFieldChange()
  },
  methods: {
    async getUrlMeta() {
      const data = await this.$store.dispatch('common/getUrlMeta', { url: this.url })
      this.remoteMeta = getActionMeta(data, this.config.method)
    },
    async getFilterPlatforms() {
      return await this.$axios.post('/api/v1/assets/platforms/filter-nodes-assets/', {
        node_ids: this.nodes,
        asset_ids: this.assets,
        platform_ids: this.platforms.map((i) => i.id || i.pk || i)
      })
    },
    async handleFieldChange() {
      const platforms = await this.getFilterPlatforms()
      let pushAccountMethods = platforms.map((i) => i.automation[this.method])
      pushAccountMethods = _.uniq(pushAccountMethods)
      // 检测是否有可设置的推送方式
      const hasCanSettingPushMethods = _.intersection(
        pushAccountMethods,
        Object.keys(this.remoteMeta)
      )
      this.setFormConfig(hasCanSettingPushMethods)
      this.isDisabled = hasCanSettingPushMethods.length <= 0
    },
    setFormConfig(methods) {
      const newForm = {}
      const remoteFieldsMeta = _.cloneDeep(_.pick(this.remoteMeta, methods))
      const fields = []
      const fieldsMeta = {}
      this.config.fields = []
      // Todo: 未来改成后端处理，生成 serializer, 这里就不用判断类型了
      const typeMapper = {
        string: 'input',
        boolean: 'switch',
        choice: 'select'
      }

      for (const method of methods) {
        const filterField = remoteFieldsMeta[method] || {}
        const inherited = inheritedParams(filterField)
        // 修改资产、节点时不点击设置按钮也需要获取form表单值暴露出去
        if (Object.prototype.hasOwnProperty.call(this.form, method)) {
          newForm[method] = this.form[method]
        }
        fields.push([filterField.label, [method]])
        fieldsMeta[method] = {
          fields: [],
          fieldsMeta: {}
        }
        if (Object.keys(filterField?.children || {}).length > 0) {
          for (const [k, v] of Object.entries(filterField.children)) {
            const item = {
              ...v,
              type: typeMapper[v.type] || 'input'
            }
            delete item.default
            if (inherited.includes(k)) {
              // AutoDataForm also applies remote defaults. Unset task fields must stay
              // absent so each selected platform can supply its own values.
              delete v.default
              item.el = { clearable: true, placeholder: this.$t('InheritPlatformSettings') }
              if (v.style?.choice_help_text) {
                item.emptyChoiceHelpText = this.$t('InheritPlatformSettingsHelp')
              }
            }
            fieldsMeta[method].fields.push(k)
            fieldsMeta[method].fieldsMeta[k] = item
          }
        }
      }

      this.form = newForm
      this.config.remoteFieldsMeta = remoteFieldsMeta
      this.config.fields = fields
      this.config.fieldsMeta = fieldsMeta
    },
    onOpenDialog() {
      this.visible = true
    },
    onSubmit(form) {
      for (const [method, params] of Object.entries(form)) {
        const inherited = inheritedParams(this.remoteMeta[method])
        if (!inherited.length || !params) continue
        for (const key of inherited) {
          if (params[key] == null || params[key] === '') delete params[key]
        }
        if (_.isEmpty(params)) delete form[method]
      }
      this.form = form
      this.$emit('input', form)
      setTimeout(() => {
        this.visible = false
      }, 100)
      this.$log.debug('Auto push form:', form)
    }
  }
}
</script>

<style scoped></style>
