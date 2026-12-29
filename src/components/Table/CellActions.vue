<template>
  <div class="cell-actions">
    <div ref="content" class="cell-actions__value" @pointerover="updateHint">
      <slot>{{ value }}</slot>
    </div>
    <button
      v-for="action in actions"
      :key="action.name"
      v-button-tooltip="action.title"
      class="cell-action"
      :class="action.class"
      type="button"
      :aria-label="action.title"
      :aria-haspopup="action.popup"
      :disabled="action.disabled"
      @focus="action.onFocus?.($event)"
      @click.stop="action.callback($event)"
    >
      <svg-icon :icon-class="action.icon" aria-hidden="true" />
    </button>
    <CopyButton v-if="copy" cell class="cell-actions__copy" :value="copyValue" />
  </div>
</template>

<script setup>
import { computed, inject, ref } from 'vue'
import CopyButton from '@/components/Common/CopyButton/index.vue'
import { updateCellOverflow } from './AutoDataTable/cell-overflow'

const props = defineProps({
  value: { type: [String, Number], default: undefined },
  actions: { type: Array, default: () => [] },
  copy: Boolean
})
const content = ref(null)
const tooltip = inject('cellOverflowTooltip', null)
// Custom formatters may display a different name from the raw field.
const copyValue = computed(() => props.value ?? (() => content.value?.textContent.trim()))

function updateHint() {
  updateCellOverflow(content.value, tooltip)
}
</script>

<style lang="scss" scoped>
.cell-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  width: 100%;
  text-align: inherit;
}

.cell-actions__value {
  min-width: 0;
  margin-inline-end: auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cell-actions__value :deep(.el-link__inner) {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cell-actions > .cell-action {
  position: relative;
}

.cell-actions > .cell-action.is-edit {
  font-size: 14px;
}

@media (hover: hover) and (pointer: fine) {
  td:not(:hover) .cell-actions > .cell-action:not(:focus-visible, .is-copied) {
    opacity: 0;
    pointer-events: none;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .cell-actions > .cell-action {
    transition: opacity 120ms ease;
  }
}
</style>
