<template>
  <DetailFormatter :col="col" :row="row" :prevent-click="formatterArgs.preventClick">
    <TableInfoPopover
      v-if="showItems"
      :key="row.id"
      :title="title"
      :loading="loading"
      popper-class="amount-info-popover"
      @before-enter="getAsyncItems"
    >
      <ul v-if="items.length" :aria-label="title">
        <li v-for="(item, index) in items" :key="index">{{ item }}</li>
      </ul>
      <div v-else class="table-info-status" role="status">
        {{ $t(failed ? 'LoadFailed' : 'NoData') }}
      </div>
      <template #reference="{ hide }">
        <span @click="!formatterArgs.preventClick && hide()">{{ amount }}</span>
      </template>
    </TableInfoPopover>
    <span v-else>{{ amount }}</span>
  </DetailFormatter>
</template>

<script>
import TableInfoPopover from '../TableInfoPopover.vue'
import DetailFormatter from './DetailFormatter.vue'
import BaseFormatter from './base.vue'

export default {
  name: 'AmountFormatter',
  components: { DetailFormatter, TableInfoPopover },
  extends: BaseFormatter,
  props: {
    formatterArgsDefault: {
      type: Object,
      default() {
        return {
          showItems: true,
          getItem(item) {
            return item.name
          },
          async: false,
          ajax: {},
          title: '',
          preventClick: false
        }
      }
    }
  },
  data() {
    return {
      loadedItems: null,
      request: null,
      failed: false
    }
  },
  computed: {
    formatterArgs() {
      return { ...this.formatterArgsDefault, ...this.col.formatterArgs }
    },
    title() {
      if (this.formatterArgs.title) {
        return this.formatterArgs.title
      }
      const label = this.col?.label || this.col?.prop || ''
      return String(label).replace('amount', '').replace('数量', '')
    },
    amount() {
      if (this.formatterArgs.async) return this.cellValue
      if (!this.cellValue || typeof this.cellValue !== 'object') return 0
      const values = Array.isArray(this.cellValue) ? this.cellValue : Object.keys(this.cellValue)
      const excluded = this.formatterArgs.cellValueToRemove || []
      return values.filter((value) => !excluded.includes(value)).length
    },
    loading() {
      return this.formatterArgs.async && !this.failed && this.loadedItems === null
    },
    items() {
      const data = this.formatterArgs.async ? this.loadedItems : this.cellValue
      const values = Array.isArray(data)
        ? data
        : Object.entries(data || {}).map(([key, value]) => ({ key, value }))
      return values.map((item) => this.formatterArgs.getItem(item)).filter(Boolean)
    },
    showItems() {
      return this.formatterArgs.showItems && this.amount > 0
    }
  },
  watch: {
    'row.id': 'resetItems',
    cellValue: 'resetItems'
  },
  beforeUnmount() {
    this.request?.abort()
  },
  methods: {
    resetItems() {
      this.request?.abort()
      this.request = null
      this.loadedItems = null
      this.failed = false
    },
    getDefaultUrl() {
      const url = new URL(this.url, location.origin)
      url.pathname += this.row.id + '/'
      return url.pathname
    },
    async getAsyncItems() {
      if (!this.formatterArgs.async || this.request || this.loadedItems !== null) return
      const { url, params, transform } = this.formatterArgs.ajax
      const controller = new AbortController()
      this.request = controller
      this.failed = false
      try {
        const response = await this.$axios.get(url || this.getDefaultUrl(), {
          params,
          signal: controller.signal
        })
        if (controller.signal.aborted) return
        const data = transform
          ? transform(response)
          : response[this.col.prop.replace('_amount', '')]
        this.loadedItems = data || []
      } catch {
        if (!controller.signal.aborted) this.failed = true
      } finally {
        if (this.request === controller) this.request = null
      }
    }
  }
}
</script>

<style scoped>
:deep(.detail) {
  padding: 0 5px;
}
</style>
