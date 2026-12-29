<template>
  <dl v-if="value?.length" class="strategy-entries">
    <template v-for="entry in value" :key="entry.id">
      <dt :class="{ 'is-rule': entry.match }">{{ entry.attr.label }}</dt>
      <dd>
        <span v-if="entry.match" class="operator">{{ entry.match.label }}</span>
        <span>{{ entry.match ? entry.value : entry.value.label }}</span>
      </dd>
    </template>
  </dl>
  <span v-else>-</span>
</template>

<script setup>
defineOptions({ inheritAttrs: false })
defineProps({ value: Array })
</script>

<style scoped>
.strategy-entries {
  display: grid;
  grid-template-columns: fit-content(35%) minmax(0, 1fr);
  align-items: baseline;
  gap: 8px 12px;
  width: 100%;
  margin: 0;
}

dt {
  min-width: 6.5em;
  padding: 1px 8px;
  border: 1px solid var(--el-color-primary-light-8);
  border-radius: var(--list-corner-radius, 4px);
  background: var(--el-color-primary-light-9);
  color: var(--color-primary-dark-2);
  font-size: 12px;
  font-weight: 400;
  text-align: center;
}

dt.is-rule {
  border-color: var(--el-color-info-light-8);
  background: var(--el-color-info-light-9);
  color: var(--el-color-info-dark-2);
}

dd {
  display: flex;
  align-items: baseline;
  gap: 12px;
  margin: 0;
  white-space: pre-wrap;
}

.operator {
  flex-shrink: 0;
  max-width: 40%;
  color: var(--color-icon-primary);
  font-size: 12px;
}
</style>
