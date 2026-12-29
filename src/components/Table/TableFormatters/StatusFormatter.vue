<template>
  <div>
    <component :is="tableTooltip || 'el-tooltip'" v-if="formatterArgs.hasTips" placement="bottom">
      <template #content>
        <div>
          <template v-if="tipsIsArray">
            <div v-for="tip of tips" :key="tip">
              <span>{{ $tooltipText(tip) }}</span>
              <br />
            </div>
          </template>
          <span v-else>
            {{ $tooltipText(tips) }}
          </span>
        </div>
      </template>
      <StatusIcon standalone :icon="icon" :class="statusKey + 'Status'" />
    </component>
    <StatusIcon v-else standalone :icon="icon" :class="statusKey + 'Status'" />
  </div>
</template>

<script>
import BaseFormatter from './base.vue'
import StatusIcon from './StatusIcon.vue'

export default {
  name: 'StatusFormatter',
  extends: BaseFormatter,
  components: { StatusIcon },
  inject: { tableTooltip: { default: null } },
  props: {
    formatterArgsDefault: {
      type: Object,
      default() {
        return {
          faChoices: {
            true: 'fa-check text-primary',
            false: 'fa-times text-danger'
          },
          getChoicesKey(val) {
            return !!val
          },
          getTip(val, col) {},
          hasTips: false
        }
      }
    }
  },
  data() {
    return {
      formatterArgs: Object.assign(this.formatterArgsDefault, this.col.formatterArgs)
    }
  },
  computed: {
    statusKey() {
      return this.formatterArgs.getChoicesKey(this.cellValue)
    },
    icon() {
      return this.formatterArgs.faChoices[this.statusKey] || ''
    },
    tips() {
      const vm = this
      return this.formatterArgs.getTip(this.cellValue, vm)
    },
    tipsIsArray() {
      return Array.isArray(this.tips)
    }
  }
}
</script>

<style scoped></style>
