<template>
  <span>
    <template v-if="marker">
      <StatusIcon
        v-if="marker.icon"
        v-button-tooltip="markerText"
        :icon="marker.icon"
        :class="marker.color"
        :aria-label="markerText"
        role="img"
        standalone
      />
      <span
        v-else
        v-button-tooltip="markerText"
        class="boolean-dash"
        :aria-label="markerText"
        role="img"
        >-</span
      >
    </template>
    <span v-else-if="!shown">-</span>
    <el-tooltip v-else :disabled="!formatterArgs.hasTips" effect="dark" placement="bottom">
      <template #content>
        <div v-sanitize="tips" />
      </template>
      <StatusLabel v-if="formatterArgs.statusLabel && key && text && text !== '-'" :status="key">
        {{ text }}
      </StatusLabel>
      <span v-else :class="status.classes" class="choices-formatter">
        <StatusIcon
          v-if="formatterArgs.showIcon && icon"
          :icon="icon"
          :standalone="!formatterArgs.showText"
        />
        <span v-if="formatterArgs.showText">{{ text }}</span>
      </span>
    </el-tooltip>
  </span>
</template>

<script>
import i18n from '@/i18n/i18n'
import BaseFormatter from './base.vue'
import StatusLabel from './StatusLabel.vue'
import StatusIcon, { splitStatusClasses } from './StatusIcon.vue'
import { booleanMarker, booleanMode } from './booleanColumn'

const formatterArgsDefault = {
  faChoices: {
    true: 'action-activate',
    false: 'status-failure'
  },
  classChoices: {
    true: 'text-primary',
    false: 'text-danger'
  },
  getKey({ row, cellValue }) {
    return cellValue && typeof cellValue === 'object' ? cellValue.value : cellValue
  },
  getText({ row, cellValue }) {
    const key = this.getKey({ row, cellValue })
    if (cellValue?.label) return cellValue.label
    if (key === true || key === 'true') return i18n.t('Yes')
    if (key === false || key === 'false') return i18n.t('No')
    return key
  },
  getIcon({ row, cellValue }) {
    const key = this.getKey({ row, cellValue })
    return this.faChoices[key]
  },
  hasTips: false,
  showIcon: true,
  showText: true,
  showFalse: true,
  getTips: ({ row, cellValue }) => {
    return cellValue
  }
}

export default {
  name: 'ChoicesFormatter',
  extends: BaseFormatter,
  components: { StatusIcon, StatusLabel },
  props: {
    formatterArgsDefault: {
      type: Object,
      default() {
        return { ...formatterArgsDefault }
      }
    }
  },
  formatterArgsDefault: formatterArgsDefault,
  data() {
    return {
      formatterArgs: Object.assign({}, this.formatterArgsDefault, this.col.formatterArgs)
    }
  },
  computed: {
    key() {
      const k = this.formatterArgs.getKey({ row: this.row, cellValue: this.cellValue })
      return k
    },
    icon() {
      const icon = this.formatterArgs.getIcon({ row: this.row, cellValue: this.cellValue })
      return icon || this.status.icon
    },
    marker() {
      const args = this.col.formatterArgs || {}
      if (
        args.statusLabel ||
        args.hasTips ||
        args.showIcon === false ||
        args.showText === true ||
        args.getKey ||
        args.getIcon ||
        args.faChoices ||
        args.classChoices
      ) {
        return null
      }
      return booleanMarker(this.key, args.booleanMode ?? booleanMode(this.col.prop), this.row)
    },
    markerText() {
      if (this.marker.icon && this.col.formatterArgs?.getText) {
        return this.formatterArgs.getText({
          row: this.row,
          cellValue: this.key === true || this.key === 'true'
        })
      }
      if (this.marker.label) return this.$t(this.marker.label)
      return this.text
    },
    status() {
      return splitStatusClasses(this.formatterArgs.classChoices[this.key])
    },
    text() {
      return this.formatterArgs.getText({ row: this.row, cellValue: this.cellValue })
    },
    tips() {
      return this.formatterArgs.getTips({ cellValue: this.cellValue, row: this.row })
    },
    shown() {
      if (this.key == null || this.key === '') return false
      if (!this.formatterArgs.showFalse && !this.key) {
        return false
      }
      return true
    }
  },
  methods: {}
}
</script>

<style scoped>
.boolean-dash {
  display: inline-block;
  width: 16px;
  text-align: center;
  color: var(--el-text-color-secondary);
}

.choices-formatter {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
</style>
