<template>
  <div class="quick-inventory">
    <Select2
      v-model="inventoryId"
      :ajax="ajax"
      :disabled="disabled"
      :multiple="false"
      :placeholder="$t('OpsInventory.Title')"
      :aria-label="$t('OpsInventory.Title')"
    />
    <TargetsPreview
      v-if="inventoryId"
      :title="$t('OpsRevision.LatestPublished')"
      :preview="preview"
      :loading="loading"
      :error="error"
      :refreshable="!disabled && !loading"
      @refresh="load"
    />
  </div>
</template>

<script>
import Select2 from '@/components/Form/FormFields/Select2.vue'
import TargetsPreview from '../Inventory/components/TargetsPreview.vue'
import { INVENTORIES_URL } from '@/utils/jms/targets'
import { inventoryTargets, loadQuickTargets } from './targets'

export default {
  components: { Select2, TargetsPreview },
  props: { disabled: Boolean, module: String, upload: Boolean },
  emits: ['change'],
  data() {
    return {
      ajax: { url: INVENTORIES_URL, useIdFilter: true },
      inventoryId: '',
      preview: null,
      loading: false,
      error: '',
      requestId: 0
    }
  },
  computed: {
    selection() {
      return [this.inventoryId, this.upload, this.upload ? 'shell' : this.module]
    }
  },
  watch: {
    selection: 'load'
  },
  beforeUnmount() {
    this.requestId++
  },
  methods: {
    async load() {
      const seq = ++this.requestId
      const id = this.inventoryId
      this.preview = null
      this.error = ''
      this.loading = !!id
      this.$emit('change', inventoryTargets(id))
      if (!id) return
      try {
        const result = await loadQuickTargets(this.$axios, id, this.module, this.upload)
        if (seq !== this.requestId) return
        const { runnable, error, missing } = result
        this.preview = {
          preflight: true,
          required_error: result.required_error,
          runnable: runnable.length,
          ungrouped: runnable.length,
          excluded_count: error.length,
          total: runnable.length + error.length,
          hosts: runnable.map((host) => ({ ...host, asset_id: host.id, address: host.ip })),
          excluded: error.map((host) => ({ ...host, asset_id: host.id })),
          missing
        }
        this.$emit('change', inventoryTargets(id, result))
      } catch {
        if (seq === this.requestId) this.error = this.$t('LoadFailed')
      } finally {
        if (seq === this.requestId) this.loading = false
      }
    }
  }
}
</script>

<style scoped>
.quick-inventory {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px;
  min-height: 0;
  overflow: auto;
  border: 1px solid var(--color-border);
  border-radius: var(--list-corner-radius, 4px);
  background: var(--panel-background-color);
}
.quick-inventory > * {
  flex: none;
}
</style>
