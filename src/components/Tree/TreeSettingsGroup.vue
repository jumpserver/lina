<template>
  <li
    class="x-tree-tools__divider"
    :class="{ 'is-section': divided, 'is-muted': muted }"
    role="separator"
  />
  <li v-if="enabled !== undefined" class="x-tree-settings__radio-list" @click.stop>
    <el-checkbox
      v-button-tooltip="toggleHint"
      class="x-tree-settings__radio"
      :model-value="enabled"
      :aria-description="toggleHint"
      @change="$emit('update:enabled', $event)"
    >
      <span v-if="toggleIcon" class="x-tree-tools__icon" aria-hidden="true">
        <svg-icon
          :icon-class="toggleIcon"
          :class="{ 'is-vertical': toggleIcon === 'action-more' }"
        />
      </span>
      <span>{{ title }}</span>
    </el-checkbox>
  </li>
  <li v-else class="x-tree-settings__title">
    <span
      v-button-tooltip="listHint"
      :class="{ 'has-hint': listHint }"
      :tabindex="listHint ? 0 : undefined"
      >{{ title }}</span
    >
  </li>
  <li v-if="enabled !== false && options.length" class="x-tree-settings__radio-list">
    <component
      :is="multiple ? 'el-checkbox-group' : 'el-radio-group'"
      :model-value="modelValue"
      :aria-label="ariaLabel || title"
      @change="$emit('change', $event)"
    >
      <component
        :is="multiple ? 'el-checkbox' : 'el-radio'"
        v-for="option in options"
        :key="option.value"
        v-button-tooltip="option.help"
        class="x-tree-settings__radio"
        :value="option.value"
      >
        <svg-icon v-if="!multiple" class="x-tree-tools__check" icon-class="tree-check" />
        <span class="x-tree-tools__icon"><svg-icon :icon-class="option.icon" /></span>
        <span>{{ option.label }}</span>
      </component>
    </component>
  </li>
</template>

<script setup>
defineProps({
  title: { type: String, required: true },
  enabled: { type: Boolean, default: undefined },
  divided: Boolean,
  muted: Boolean,
  toggleIcon: { type: String, default: '' },
  toggleHint: { type: String, default: '' },
  ariaLabel: { type: String, default: '' },
  multiple: Boolean,
  modelValue: [String, Array],
  options: { type: Array, default: () => [] },
  listHint: { type: String, default: '' }
})
defineEmits(['change', 'update:enabled'])
</script>

<style scoped>
.is-vertical {
  transform: rotate(90deg);
}

.has-hint {
  cursor: default;
  text-decoration: underline dotted;
  text-underline-offset: 3px;
}
</style>
