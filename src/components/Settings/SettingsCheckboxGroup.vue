<template>
  <div v-if="description" :id="descriptionId" class="help-block">{{ description }}</div>
  <el-checkbox-group
    class="settings-checkbox-grid settings-checkbox-list"
    :model-value="value"
    :disabled="disabled"
    :aria-describedby="description ? descriptionId : undefined"
    @change="$emit('change', $event)"
  >
    <el-checkbox
      v-for="option in options"
      :key="option.value"
      :value="option.value"
      :disabled="option.disabled || undefined"
    >
      <span>{{ option.label }}</span>
      <span v-if="option.description" class="settings-checkbox-list__description">
        {{ option.description }}
      </span>
    </el-checkbox>
  </el-checkbox-group>
</template>

<script>
import { useId } from 'vue'

export default {
  name: 'SettingsCheckboxGroup',
  inheritAttrs: false,
  props: {
    value: { type: Array, default: () => [] },
    options: { type: Array, default: () => [] },
    description: { type: String, default: '' },
    disabled: Boolean
  },
  emits: ['change'],
  setup() {
    return { descriptionId: useId() }
  }
}
</script>

<style scoped>
.settings-checkbox-list {
  --settings-checkbox-columns: 1;
}

.settings-checkbox-list :deep(.el-checkbox__inner) {
  border-radius: var(--list-corner-radius, 4px) !important;
}

.settings-checkbox-list__description {
  flex-basis: 100%;
  margin-top: 3px;
  color: var(--color-text-secondary);
  font-size: 12px;
  line-height: 1.6;
}
</style>
