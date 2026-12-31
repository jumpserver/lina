<template>
  <div>
    <DataForm
      v-bind="forwardedAttrs"
      v-if="!loading"
      ref="dataForm"
      :fields="totalFields"
      :form="iForm"
      :server-errors="serverErrors"
      :collapsed-fields="collapsedFields"
      :field-groups="fieldGroups"
      @submit="handleSubmit"
      @invalid="handleInvalid"
      @update:form="groupForm = $event"
    >
      <template v-for="(group, i) in groups" #[`section:${group.name}`]>
        <FormGroupHeader
          v-if="group.subgroup && group.sectionTitle && !groupHidden(group, i)"
          :group="{ title: group.sectionTitle }"
          :line="i !== 0 && !groupHidden(groups[i - 1], i - 1)"
          :collapsed="isSectionCollapsed(group)"
          @toggle="toggleSection(group)"
        />
      </template>
      <template v-for="(group, i) in groups" #[`id:${group.name}`]>
        <FormGroupHeader
          v-if="!groupHidden(group, i)"
          v-show="!isSectionCollapsed(group)"
          :key="'group-' + group.name"
          :group="group"
          :index="i"
          :line="!group.subgroup && i !== 0 && !groupHidden(groups[i - 1], i - 1)"
          :collapsed="!!collapsedGroups[group.name]"
          @toggle="toggleGroup(group)"
        />
      </template>
      <template v-if="$slots['form-actions']" #form-actions="actions">
        <slot name="form-actions" v-bind="actions" />
      </template>
    </DataForm>
  </div>
</template>

<script>
import { getActionMeta } from '@/api/common'
import { FormFieldGenerator } from '@/components/Form/AutoDataForm/utils'
import { UniqueCheck } from '@/components/Form/DataForm/rules'
import FormGroupHeader from '@/components/Form/FormGroupHeader/index.vue'
import { getErrorResponseMsg } from '@/utils/common/index'
import DataForm from '../DataForm/index.vue'
import * as _ from 'lodash-es'

export default {
  name: 'AutoDataForm',
  components: {
    DataForm,
    FormGroupHeader
  },
  inheritAttrs: false,
  emits: ['submit', 'invalid', 'afterRemoteMeta', 'afterGenerateColumns', 'formReady'],
  props: {
    url: {
      type: String,
      required: true
    },
    method: {
      type: String,
      default: 'post'
    },
    fields: {
      type: Array,
      default: () => {
        return []
      }
    },
    form: {
      type: Object,
      default: () => ({})
    },
    fieldsMeta: {
      type: Object,
      default: () => ({})
    },
    remoteFieldsMeta: {
      type: Object,
      default: null
    }
  },
  provide() {
    return {
      expandFormFields: (names) => this.expandGroupsOf(names),
      clearServerFieldError: (name) => {
        if (this.serverErrors[name]) this.setFieldError(name, '')
      }
    }
  },
  data() {
    return {
      remoteMeta: {},
      totalFields: [],
      loading: true,
      groupForm: null,
      groups: [],
      collapsedGroups: {},
      collapsedSections: {},
      errors: {},
      serverErrors: {}
    }
  },
  computed: {
    fieldGroups() {
      return this.groups
        .filter((group) => group.subgroup)
        .map((group) => ({
          id: group.name,
          fields: group.fields.map((field) => field.id || field.prop),
          hidden: this.groupHidden(group) || this.isSectionCollapsed(group),
          collapsed: !!this.collapsedGroups[group.name]
        }))
    },
    groupSections() {
      let section = null
      return Object.fromEntries(
        this.groups.map((group) => {
          if (!group.subgroup) section = null
          if (group.sectionTitle) section = group.name
          return [group.name, section]
        })
      )
    },
    collapsedFields() {
      return [
        ...new Set(
          this.groups.flatMap((group) =>
            this.collapsedGroups[group.name] || this.isSectionCollapsed(group)
              ? group.fields.map((field) => field.id || field.prop)
              : []
          )
        )
      ]
    },
    forwardedAttrs() {
      const attrs = { ...this.$attrs }
      delete attrs.onSubmit
      delete attrs.onInvalid
      return attrs
    },
    dataForm() {
      return this.$refs.dataForm
    },
    iForm() {
      const iForm = {}
      Object.entries(this.form).forEach(([key, value]) => {
        // 初始值是 choice 对象
        if (value && typeof value === 'object' && value.label && value.value !== undefined) {
          iForm[key] = value.value
        } else if (
          Array.isArray(value) &&
          value.length > 0 &&
          typeof value[0] === 'object' &&
          value[0].label &&
          value[0].value !== undefined
        ) {
          iForm[key] = value.map((item) => item.value)
        } else {
          iForm[key] = value
        }
      })
      return iForm
    }
  },
  mounted() {
    // this.$log.debug('>>> Method: ', this.method)
    this.optionUrlMetaAndGenerateColumns()
  },
  methods: {
    isSectionCollapsed(group) {
      return !!this.collapsedSections[this.groupSections[group.name]]
    },
    toggleGroup(group) {
      this.collapsedGroups[group.name] = !this.collapsedGroups[group.name]
    },
    toggleSection(group) {
      const section = this.groupSections[group.name]
      if (section) this.collapsedSections[section] = !this.collapsedSections[section]
    },
    handleSubmit(...args) {
      this.$emit('submit', ...args)
    },
    handleInvalid(valid, fields = []) {
      this.expandGroupsOf(fields)
      this.$emit('invalid', valid)
    },
    async optionUrlMetaAndGenerateColumns() {
      let data = { actions: {} }
      if (this.url && !this.remoteFieldsMeta) {
        data = await this.$store.dispatch('common/getUrlMeta', { url: this.url })
      }
      this.remoteMeta = this.remoteFieldsMeta || getActionMeta(data, this.method)
      this.$emit('afterRemoteMeta', this.remoteMeta)
      this.generateColumns()
      this.$emit('afterGenerateColumns', this.totalFields)
      this.cleanFormValue()
      // 初始化时清空错误
      this.serverErrors = {}
      this.loading = false
      await this.$nextTick()
      this.groupForm = this.dataForm?.getFormValue() || this.iForm
      this.$emit('formReady', this.groupForm)
    },
    generateColumns() {
      const generator = new FormFieldGenerator()
      this.totalFields = generator.generateFields(this.fields, this.fieldsMeta, this.remoteMeta)
      this.groups = generator.groups
      for (const group of this.groups) {
        if (group.collapsed && !(group.name in this.collapsedGroups)) {
          this.collapsedGroups[group.name] = true
        }
      }
      this.$log.debug('Total fields: ', this.totalFields)
      this.applyUniqueRules()
    },
    applyUniqueRules() {
      const fields = this.totalFields || []
      const currentIdGetter = () => {
        const method = (this.method || '').toLowerCase()
        if (!['put', 'patch'].includes(method)) {
          return null
        }
        return this.$route?.params?.id || this.form?.id || this.iForm?.id
      }

      // 移除 url 后拼接的参数
      const defaultListUrl = (() => {
        try {
          const u = new URL(this.url, location.origin)
          u.pathname = u.pathname.replace(
            /\/(\d+|[0-9a-fA-F-]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12})\/?$/,
            '/'
          )
          return u.origin ? u.origin + u.pathname : u.pathname
        } catch (e) {
          return (this.url || '').replace(
            /\/(\d+|[0-9a-fA-F-]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12})\/?($|\?)/,
            '/$2'
          )
        }
      })()

      fields.forEach((field) => {
        const conf = field?.uniqueCheck

        if (!conf) return

        const confObj = typeof conf === 'object' ? conf : {}
        const param = confObj.param || field.prop || field.id
        const url = confObj.url || defaultListUrl
        const label = confObj.label || field.label || param
        const entityName = confObj.entityName || ''

        if (!Array.isArray(field.rules)) field.rules = []

        field.rules.push(
          UniqueCheck({
            url,
            param,
            label,
            entityName,
            getIgnoreId: currentIdGetter,
            fieldName: field.prop || field.id
          })
        )
      })
    },
    _cleanFormValue(form, remoteMeta) {
      if (!form) {
        form = {}
      }
      for (const [k, v] of Object.entries(remoteMeta)) {
        let valueSet = form[k]
        if (v.type === 'nested object' && v.children) {
          // 有一些字段属性时 nested object 类型，但是没有 children，没有children的不需要走递归逻辑，
          // 比如：认证配置中的属性映射字段
          if (typeof valueSet !== 'object') {
            // 处理一些前端没有设置初始值的情况
            valueSet = {}
          }
          form[k] = valueSet
          this._cleanFormValue(valueSet, v.children)
        }
        if (valueSet !== undefined) {
          continue
        }
        if (v.default === undefined) {
          continue
        }
        form[k] = v.default
      }
    },
    cleanFormValue() {
      this._cleanFormValue(this.iForm, this.remoteMeta)
    },
    _getElFormInstance() {
      try {
        return this.$refs?.dataForm?.$refs?.form?.$refs?.elForm || null
      } catch (e) {
        return null
      }
    },
    /**
     * @description 仅清理 UI 的错误展示,不触发表单内容重建
     */
    clearAllFieldErrors() {
      const elForm = this._getElFormInstance()
      if (elForm && Array.isArray(elForm.fields)) {
        elForm.fields.forEach((item) => {
          item.validateMessage = ''
          item.validateState = ''
        })
      }
      // 不修改 totalFields/attrs，避免触发 content 重建导致输入丢失
      this.serverErrors = {}
    },
    setFieldError(name, error) {
      error = (error || '').toString().replace(/[。.]+$/, '')
      const elForm = this._getElFormInstance()
      if (elForm && Array.isArray(elForm.fields)) {
        const item = elForm.fields.find((f) => f.prop === name)
        if (item) {
          item.validateMessage = error
          item.validateState = error ? 'error' : ''
        }
      }
      // 不写入 totalFields，避免触发 innerContent 变化导致表单值被覆盖
      this.serverErrors = {
        ...this.serverErrors,
        [name]: error
      }
    },
    setErrors(errors) {
      const mapped = {}
      Object.entries(errors || {}).forEach(([k, v]) => {
        const field = this.totalFields.find((item) => item.prop === k)
        // DRF keys errors for individual list items by their index.
        const isListItemError =
          this.remoteMeta[k]?.type === 'list' && _.isPlainObject(v) && !field?.passServerErrors
        mapped[k] = this.normalizeError(
          isListItemError ? Object.values(v).flat() : v,
          field?.passServerErrors
        )
      })
      this.serverErrors = mapped
      const elForm = this._getElFormInstance()
      const renderedProps = new Set()
      if (elForm && Array.isArray(elForm.fields)) {
        elForm.fields.forEach((item) => {
          renderedProps.add(item.prop)
          const error = mapped[item.prop]
          const msg = typeof error === 'string' ? error : ''
          item.validateMessage = msg
          item.validateState = msg ? 'error' : ''
        })
      }
      const shownNames = Object.keys(mapped).filter((name) => renderedProps.has(name))
      this.expandGroupsOf(shownNames)
      return this.describeErrors(_.omit(errors || {}, shownNames))
    },
    // Reveal invalid fields before the form scrolls to the first error.
    expandGroupsOf(names) {
      const wanted = new Set(names)
      this.groups.forEach((group) => {
        if (!group.fields.some((field) => wanted.has(field.id || field.prop))) return
        this.collapsedGroups[group.name] = false
        const section = this.groupSections[group.name]
        if (section) this.collapsedSections[section] = false
      })
    },
    // Messages for errors that no rendered field displays, labelled with their field name.
    describeErrors(errors) {
      return Object.entries(errors)
        .map(([name, value]) => {
          const msg = value == null ? '' : getErrorResponseMsg(value)
          if (!msg) return ''
          if (['non_field_errors', 'detail'].includes(name)) return msg
          const label =
            this.totalFields.find((field) => field.prop === name)?.label ||
            this.remoteMeta[name]?.label ||
            name
          return `${label}: ${msg}`
        })
        .filter(Boolean)
    },
    normalizeError(error, preserveListStructure = false) {
      // DRF nested serializers return objects such as
      // { meta: { SFTP_HOST: ['This field is required.'] } }.
      // Keep that structure so NestedField can route each message to its input.
      if (_.isPlainObject(error)) {
        return Object.fromEntries(
          Object.entries(error).map(([key, value]) => [
            key,
            this.normalizeError(value, preserveListStructure)
          ])
        )
      }
      // Join ordinary field messages while preserving the existing list-serializer fallback.
      if (Array.isArray(error) && error.every((item) => typeof item === 'string')) {
        return error.join('; ')
      }
      if (Array.isArray(error) && error.every((item) => _.isPlainObject(item))) {
        if (preserveListStructure) {
          return error.map((item) => this.normalizeError(item, true))
        }
        const messages = []
        error.forEach((item) => {
          Object.values(item).forEach((value) => {
            if (Array.isArray(value)) {
              messages.push(...value)
            }
          })
        })
        return messages.join(' ')
      }
      // Preserve the previous JSON fallback for unsupported arrays and other
      // object-shaped errors instead of exposing values such as "[object Object]".
      if (typeof error === 'object' && error !== null) {
        return JSON.stringify(error) || ''
      }
      return String(error || '')
    },
    groupHidden(group, i) {
      for (const field of group.fields) {
        let hidden = field.hidden
        if (typeof hidden === 'function') {
          hidden = hidden(this.groupForm || this.iForm)
        }
        if (!hidden) {
          return false
        }
      }
      return true
    }
  }
}
</script>
