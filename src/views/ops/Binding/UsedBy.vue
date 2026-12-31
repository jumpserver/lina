<template>
  <div class="used-by">
    <div v-if="!items.length" class="used-by__empty">{{ $t('OpsCredential.NotUsed') }}</div>
    <ul v-else class="used-by__list">
      <li v-for="item in items" :key="item.id">
        <router-link
          :to="{
            name: item.type === 'inventory' ? 'InventoryDetail' : 'JobDetail',
            params: { id: item.id }
          }"
        >
          <span v-if="item.type === 'inventory'">{{ $t('OpsInventory.Title') }} · </span
          >{{ item.name }}
        </router-link>
      </li>
    </ul>
  </div>
</template>

<script>
// Job templates whose draft binds a credential or variable set (the detail's `used_by`).
export default {
  name: 'UsedBy',
  props: {
    items: { type: Array, default: () => [] }
  }
}
</script>

<style lang="scss" scoped>
.used-by__empty {
  color: var(--el-text-color-secondary);
}

.used-by__list {
  margin: 0;
  padding-left: 18px;
  line-height: 24px;
}
</style>
