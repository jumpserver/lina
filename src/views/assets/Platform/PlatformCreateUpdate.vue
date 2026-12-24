<template>
  <div v-if="!loading" class="platform-form">
    <GenericCreateUpdatePage
      :after-get-form-value="afterGetFormValue"
      :after-get-remote-meta="handleAfterGetRemoteMeta"
      :clean-form-value="cleanFormValue"
      :clone-name-suffix="1"
      :fields="fields"
      :fields-meta="fieldsMeta"
      :has-detail-in-msg="false"
      :has-reset="false"
      :initial="initial"
      :perform-submit="performSubmit"
      :url="url"
      @submit-success="onSubmitSuccess"
    />
  </div>
</template>

<script>
import GenericCreateUpdatePage from '@/layout/components/GenericCreateUpdatePage'
import { platformFieldsMeta, setAutomations, updateAutomationParams } from './const'
import { getVisiblePlatformProtocols } from '../assetProtocols'
import * as _ from 'lodash-es'

export default {
  name: 'PlatformCreateUpdate',
  components: {
    GenericCreateUpdatePage
  },
  emits: ['submitSuccess'],
  data() {
    return {
      loading: true,
      showDialog: false,
      settingItem: {
        setting: {},
        name: '',
        port: 0
      },
      suMethodLimits: [],
      suMethods: [],
      initial: {
        comment: '',
        charset: 'utf-8',
        category_type: ['host', 'linux'],
        automation: {
          ansible_enabled: true
        }
      },
      fields: [
        [this.$t('Basic'), ['name', 'category_type', 'icon']],
        [
          this.$t('Config'),
          ['protocols', 'su_enabled', 'su_method', 'gateway_enabled', 'ds_enabled', 'charset']
        ],
        [this.$t('Automations'), ['automation']],
        [this.$t('Other'), ['comment']]
      ],
      fieldsMeta: platformFieldsMeta(this),
      url: `/api/v1/assets/platforms/`,
      cleanFormValue: (values) => {
        const protocols = values['protocols'] || []
        const automation = values['automation'] || {}
        const category_type = values['category_type']
        const ansibleConfig = automation?.['ansible_config'] || {}
        automation.ansible_config =
          ansibleConfig instanceof Object ? ansibleConfig : JSON.parse(ansibleConfig)

        if (Object.prototype.hasOwnProperty.call(automation, 'id')) {
          delete automation['id']
        }
        values['protocols'] = protocols.map((i) => {
          if (Object.prototype.hasOwnProperty.call(i, 'id')) {
            delete i['id']
          }
          return i
        })
        values['category'] = category_type[0]
        values['type'] = category_type[1]
        return values
      },
      afterGetFormValue: (obj) => {
        const cloning =
          this.$attrs.action === 'clone' ||
          this.$context.get('action') === 'clone' ||
          Boolean(this.$context.get('clone_from'))
        if (cloning && obj.internal) {
          obj.protocols = getVisiblePlatformProtocols(obj.protocols, obj.internal)
        }
        Object.assign(this.fieldsMeta.icon.el, {
          category: obj.category?.value || obj.category || this.$context.get('category') || 'host',
          platformType: obj.type?.value || obj.type || this.$context.get('type') || 'linux',
          defaultIconUrl: cloning ? '' : obj.default_icon_url || '',
          initialIconUrl: obj.icon_url || ''
        })
        if (obj.icon_file) obj.icon = obj.icon_file
        else if (cloning && !obj.icon && obj.resolved_icon) obj.icon = obj.resolved_icon
        updateAutomationParams(this, obj)
        if (obj['category'] && obj['type']) {
          obj['category_type'] = [obj['category'].value, obj['type'].value]
        }
        obj.protocols = obj.protocols?.map((i) => {
          if (i.name === 'http') {
            i.display_name = 'http(s)'
          }
          return i
        })
        return obj
      },
      async performSubmit({ icon, ...values }) {
        if (icon instanceof File) {
          values.icon_upload = await new Promise((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(reader.result)
            reader.onerror = () => reject(reader.error)
            reader.readAsDataURL(icon)
          })
        } else if (!/^(?:\/|https?:\/\/)/.test(icon || '')) {
          values.icon = icon || ''
          values.icon_upload = null
        }
        try {
          return await this.$axios[this.method](this.iUrl, values)
        } catch (error) {
          const errors = error.response?.data
          if (errors?.icon_upload) errors.icon = errors.icon_upload
          throw error
        }
      },
      defaultOptions: {}
    }
  },
  watch: {},
  async mounted() {
    try {
      await this.setCategories()
      await this.setConstraints()
    } finally {
      this.loading = false
    }
  },
  methods: {
    onSubmitSuccess(res) {
      this.$store.dispatch('assets/cleanPlatforms')
      this.$emit('submitSuccess', res)
    },
    updateSuMethodOptions() {
      const options = this.suMethods.filter((i) => {
        return this.suMethodLimits.includes(i.value)
      })
      this.fieldsMeta.su_method.options = options
      if (options.length > 0) {
        this.initial.su_method = options[0]?.value
      }
    },
    handleAfterGetRemoteMeta(meta) {
      this.suMethods = meta?.su_method?.choices || []
      this.updateSuMethodOptions()
    },
    async updateSuMethods(constrains) {
      this.suMethodLimits = constrains['su_methods'] || []
      this.updateSuMethodOptions()
      this.initial.su_method = this.suMethodLimits[0]
    },
    async setCategories() {
      const category = this.$context.get('category')
      const type = this.$context.get('type')
      const state = await this.$store.dispatch('assets/getAssetCategories')
      this.fieldsMeta.category_type.el.options = state.assetCategoriesCascader
      if (category && type) {
        this.initial.category_type = [category, type]
      }
      if (category && type) {
        this.url += `?category=${category}&type=${type}`
      }
      return new Promise((resolve, reject) => resolve(true))
    },
    async setConstraints() {
      const category = this.$context.get('category')
      const type = this.$context.get('type')
      const url = `/api/v1/assets/categories/constraints/?category=${category}&type=${type}`
      const constraints = await this.$axios.get(url)
      this.defaultOptions = constraints

      let protocols = constraints?.protocols || []
      protocols = protocols?.map((i) => {
        if (i.name === 'http') {
          i.display_name = 'http(s)'
        }
        return i
      })
      this.fieldsMeta.protocols.el.choices = protocols
      this.fieldsMeta.protocols.el.assetType = type

      const fieldsCheck = ['gateway_enabled', 'su_enabled']
      for (const field of fieldsCheck) {
        const disabled = constraints[field] === false
        this.initial[field] = !disabled
        _.set(this.fieldsMeta, `${field}.el.disabled`, disabled)
      }

      const fieldsHidden = ['charset', 'ds_enabled']
      for (const field of fieldsHidden) {
        if (constraints[field] === false) {
          this.fieldsMeta[field].hidden = () => true
        }
      }

      await setAutomations(this)
      if (type === 'website') {
        this.initial.automation.ansible_enabled = false
      }
      await this.updateSuMethods(constraints)
    }
  }
}
</script>

<style lang="scss" scoped>
.platform-form :deep() {
  .el-cascader {
    width: 100%;
  }

  // 自动化方法行:method 下拉与参数设置按钮已由 AutomationMethodField 组件拼成一体的
  // input-group(下拉在左、齿轮按钮 append 在右),整个控件占满整行即可。
  .item-method.el-form-item {
    .el-form-item__content {
      width: 100%;
    }
  }
}
</style>
