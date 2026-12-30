<template>
  <Drawer
    :title="title"
    :component-props="{ drawerContext: { isDrawer: true, action: 'detail' } }"
    :close-on-click-modal="!busy"
    :close-on-press-escape="!busy"
    :show-close="!busy"
    class="risk-batch-drawer"
  >
    <template #heading>
      <DetailHeading
        :title="title"
        :icon="{ name: 'nav-shield-alert' }"
        :badges="[{ key: 'count', text: $t('RiskBatch.Count', { count }) }]"
      />
    </template>
    <div class="batch-review">
      <slot />
    </div>
  </Drawer>
</template>

<script setup>
import Drawer from '@/components/Drawer/index.vue'
import DetailHeading from '@/layout/components/GenericDetailPage/DetailHeading.vue'
defineProps({ title: String, count: Number, busy: Boolean })
</script>

<style scoped>
.batch-review {
  display: flex;
  min-height: 0;
  flex-direction: column;
  --batch-padding: 20px;
  container-type: inline-size;
  height: 100%;
  color: var(--el-text-color-regular);
  background: var(--panel-background-color);
}
</style>
