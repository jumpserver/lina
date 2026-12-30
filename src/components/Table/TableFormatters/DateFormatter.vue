<template>
  <span class="date" v-button-tooltip.verbatim="relative && cellValue ? fullValue : undefined">{{
    dateValue
  }}</span>
</template>

<script>
import BaseFormatter from './base.vue'
import moment from 'moment'
import { toSafeLocalDateStr } from '@/composables/useDateTime'
import { getMomentLocale } from '@/i18n/moment'
import { safeDate } from '@/utils/common/time'

export default {
  name: 'DateFormatter',
  extends: BaseFormatter,
  computed: {
    // `formatterArgs: { relative: true }` shows "2 months ago" with the exact time on hover,
    // for columns where recency matters more than the timestamp (e.g. last login).
    relative() {
      return Boolean(this.col?.formatterArgs?.relative)
    },
    fullValue() {
      return toSafeLocalDateStr(this.cellValue)
    },
    dateValue() {
      if (!this.cellValue) return '-'
      if (!this.relative) return this.fullValue
      const time = safeDate(this.cellValue).getTime()
      if (Number.isNaN(time)) return this.fullValue
      return moment(time).locale(getMomentLocale(this.$i18n.locale)).fromNow()
    }
  }
}
</script>
