<template>
  <div class="inventory-select">
    <Select2
      :model-value="modelValue"
      :ajax="ajax"
      :disabled="disabled"
      :multiple="false"
      @change="select"
    />
    <el-button
      v-if="$hasPerm('ops.add_inventory') && $store.getters['opsWorkspace/perms'].edit"
      :disabled="disabled"
      @click="creating = true"
    >
      <el-icon><Plus /></el-icon>
      {{ $t('OpsInventory.Create') }}
    </el-button>
    <Dialog
      v-if="creating"
      v-model:visible="creating"
      :title="$t('OpsInventory.Create')"
      :show-buttons="false"
      width="1000px"
    >
      <InventoryCreateUpdate embedded @created="onCreated" />
    </Dialog>
  </div>
</template>

<script>
import Dialog from '@/components/Dialog/index.vue'
import Select2 from '@/components/Form/FormFields/Select2.vue'
import { INVENTORIES_URL } from '@/utils/jms/targets'
import InventoryCreateUpdate from '../../Inventory/InventoryCreateUpdate.vue'

export default {
  components: { Dialog, Select2, InventoryCreateUpdate },
  inheritAttrs: false,
  props: {
    modelValue: { type: String, default: '' },
    disabled: Boolean
  },
  emits: ['update:modelValue', 'change', 'input'],
  data() {
    return { ajax: { url: INVENTORIES_URL, useIdFilter: true }, creating: false }
  },
  methods: {
    select(id) {
      this.$emit('update:modelValue', id)
      this.$emit('change', id)
    },
    onCreated(inventory) {
      this.creating = false
      this.select(inventory.id)
    }
  }
}
</script>

<style scoped lang="scss">
.inventory-select {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  width: 100%;
  gap: 8px;

  .select2 {
    flex: 1 1 180px;
    min-width: 0;
  }
}
</style>
