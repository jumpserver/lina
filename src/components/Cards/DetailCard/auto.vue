<template>
  <IBox v-if="loading" style="width: 100%; height: 200px" />
  <div v-else>
    <DetailCard
      v-bind="$attrs"
      v-if="hasObject && items.length > 0"
      :items="validItems"
      :loading="loading"
    />
  </div>
</template>

<script>
import { getActionMeta } from '@/api/common'
import IBox from '@/components/Common/IBox/index.vue'
import { copy } from '@/utils/common/index'
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import { h, markRaw } from 'vue'
import LabelsDetailFormatter from '../Formatters/LabelsDetailFormatter.vue'
import DetailCard from './index.vue'
import IdentifierValue from './IdentifierValue.vue'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function isIdentifier(name, value) {
  return typeof value === 'string' && (name === 'id' || UUID.test(value))
}

export default {
  name: 'AutoDetailCard',
  components: { IBox, DetailCard },
  props: {
    object: {
      type: Object,
      default: () => ({})
    },
    url: {
      type: String,
      required: true
    },
    fields: {
      type: Array,
      default: null
    },
    excludes: {
      type: Array,
      default: null
    },
    showUndefined: {
      type: Boolean,
      default: true
    },
    formatters: {
      type: Object,
      default: () => ({})
    },
    fieldsMeta: {
      type: Object,
      default: () => ({})
    },
    nested: {
      type: String,
      default: null
    }
  },
  data() {
    return {
      items: [],
      loading: true
    }
  },
  computed: {
    iObject() {
      if (this.nested) {
        return this.object[this.nested] || {}
      } else {
        return this.object
      }
    },
    hasObject() {
      return Object.keys(this.iObject).length > 0
    },
    validItems() {
      const groups = []
      let parent
      for (const item of this.items) {
        if (!this.isHidden(item)) {
          parent = null
          continue
        }
        const dependsOn = this.fieldsMeta[item.name]?.dependsOn
        if (dependsOn && parent?.name === dependsOn) {
          parent.children = [...(parent.children || []), item]
        } else {
          parent = { ...item }
          groups.push(parent)
        }
      }
      return groups
    }
  },
  async mounted() {
    await this.optionAndGenFields()
    this.loading = false
  },
  methods: {
    defaultFormatter(fields) {
      const formatter = {}
      for (const name of fields) {
        formatter[name] = function (item, val) {
          if (val === '-') {
            return h('span', '-')
          }
          if (isIdentifier(name, val)) {
            return h(IdentifierValue, { value: val })
          }
          return h(
            'span',
            {
              style: { cursor: 'pointer' },
              onClick: () => copy(val),
              title: val
            },
            val
          )
        }
      }
      return formatter
    },
    isHidden(item) {
      let has = item.has
      if (typeof has === 'function') {
        has = has()
      }
      if (has === undefined) {
        has = true
      }
      return has
    },
    parseValue(value, tp) {
      if (value === null || value === '') {
        value = '-'
      } else if (value === 0) {
        value = 0
      } else if (tp === 'datetime') {
        value = toSafeLocalDateStr(value)
      } else if (tp === 'labeled_choice') {
        value = value?.['label']
      } else if (tp === 'related_field' || tp === 'nested object' || value?.name) {
        value = value?.['name']
      } else if (tp === 'm2m_related_field') {
        value = value?.map((item) => item['name']).join(', ')
      } else if (tp === 'boolean') {
        value = value ? this.$t('Yes') : this.$t('No')
      }
      return value
    },
    getComponentByName(name) {
      if (name === 'labels') {
        return LabelsDetailFormatter
      }
      return null
    },
    parseArrayValue(value, excludes, label, name) {
      if (Array.isArray(value)) {
        const tp = typeof value[0]
        let object = {}

        if (value.length === 0) {
          object = {
            name,
            key: label,
            value: '-'
          }
          return this.items.push(object)
        }

        // 如果是空数组，那么循环体将不会执行
        for (const [index, item] of value.entries()) {
          if (tp === 'object') {
            const firstValue = value[0]
            if (Object.prototype.hasOwnProperty.call(firstValue, 'name')) {
              value.forEach((item) => {
                const fieldName = `${name}.${item.name}`
                if (excludes.includes(fieldName)) {
                  return
                }
                object = {
                  key: item.label,
                  value: item.value
                }
              })
            } else {
              const fieldName = `${name}.${item.name}`
              if (excludes.includes(fieldName)) {
                continue
              }
              object = {
                key: item.label,
                value: item.value
              }
            }
          } else if (tp === 'string') {
            object = {
              value: value[index]
            }
            if (index === 0) {
              object['key'] = label
            }
          }
          if (index !== value.length - 1) {
            object['class'] = 'array-item'
          }
          object.name = name
          this.items.push(object)
        }
      }
    },
    async optionAndGenFields() {
      const data = await this.$store.dispatch('common/getUrlMeta', { url: this.url })
      let remoteMeta = getActionMeta(data, 'GET')
      if (this.nested) {
        remoteMeta = remoteMeta[this.nested]?.children || remoteMeta || {}
      }
      let fields = this.fields
      fields = fields || Object.keys(remoteMeta)
      const defaultExcludes = ['org_id']
      const excludes = (this.excludes || []).concat(defaultExcludes)
      fields = fields.filter((item) => !excludes.includes(item))
      const defaultFormatter = this.defaultFormatter(fields)
      this.items = []

      for (const name of fields) {
        if (typeof name === 'object') {
          this.items.push(name)
          continue
        }
        const path = name.split('.')
        const fieldMeta = path.reduce(
          (meta, key, index) => (index === 0 ? meta?.[key] : meta?.children?.[key]),
          remoteMeta
        )
        if (!fieldMeta) {
          continue
        }
        if (fieldMeta['write_only']) {
          continue
        }

        let value = path.reduce((object, key) => object?.[key], this.iObject)
        const label = fieldMeta.label

        const component = this.getComponentByName(name)
        if (component) {
          this.items.push({
            name,
            key: label,
            value: value,
            component: markRaw(component)
          })
          continue
        }

        const formatter = this.formatters[name]
        if (formatter) {
          this.items.push({
            name,
            key: label,
            value: value,
            formatter: typeof formatter === 'object' ? markRaw(formatter) : formatter
          })
          continue
        }

        if (Array.isArray(value)) {
          this.parseArrayValue(value, excludes, label, name)
          continue
        }
        value = this.parseValue(value, fieldMeta.type)

        if (value === undefined) {
          if (this.showUndefined) {
            value = '-'
          } else {
            continue
          }
        }

        const item = {
          name,
          key: label,
          value: value,
          formatter: defaultFormatter[name]
        }
        this.items.push(item)
      }
    }
  }
}
</script>

<style scoped></style>
