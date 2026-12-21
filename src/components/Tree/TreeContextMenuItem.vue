<template>
  <button
    type="button"
    role="menuitem"
    tabindex="-1"
    class="rmenu x-tree-context-menu__item"
    :class="{ disabled, 'is-disabled': disabled, 'is-danger': danger }"
    :disabled="disabled"
    :aria-disabled="disabled"
    @click="!disabled && $emit('click')"
  >
    <Icon :icon="icon" class="x-tree-tools__icon" aria-hidden="true" />
    <span class="x-tree-context-menu__label">{{ label }}</span>
    <svg
      v-if="external"
      class="tree-menu__external-icon"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3.5 12.5 12 4M4.5 4H12v7.5"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  </button>
</template>

<script setup>
import Icon from '@/components/Widgets/Icon'

defineProps({
  icon: { type: String, required: true },
  label: { type: String, required: true },
  danger: Boolean,
  disabled: Boolean,
  external: Boolean
})
defineEmits(['click'])
</script>

<style scoped>
.x-tree-context-menu__item {
  border: none;
  text-align: start;
}

.x-tree-context-menu__label {
  min-width: 0;
}

.tree-menu__external-icon {
  flex: none;
  margin-left: auto;
  width: 12px;
  height: 12px;
  visibility: hidden;
  color: var(--tree-muted-color);
}
</style>
