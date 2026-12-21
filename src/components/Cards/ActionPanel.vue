<template>
  <IBox
    v-show="!hidden"
    v-bind="$attrs"
    :id="id"
    :title="title"
    class="action-panel"
    :class="{ 'is-railed': railed }"
  >
    <template #header>
      <div class="panel-title">
        <svg-icon :icon-class="icon" aria-hidden="true" />
        <span>{{ $t(title) }}</span>
        <span v-if="count != null" class="panel-count">{{ count }}</span>
        <span v-if="pending" class="panel-pending">+{{ pending }}</span>
      </div>
    </template>
    <div class="panel-content">
      <slot />
    </div>
  </IBox>
</template>

<script setup>
import { computed, inject, onBeforeUnmount, reactive, toRef, useId } from 'vue'
import IBox from '@/components/Common/IBox/index.vue'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  icon: { type: String, default: 'nav-sliders' },
  title: { type: String, required: true },
  count: { type: Number, default: null },
  pending: { type: Number, default: 0 }
})
const id = useId()
// On narrow pages TwoCol folds the panels into a rail and opens one at a time above the record.
// v-show keeps pending selections and component refs while a panel is folded.
const layout = inject('detailPanels', null)
const entry = reactive({
  id,
  icon: toRef(props, 'icon'),
  title: toRef(props, 'title'),
  count: toRef(props, 'count'),
  pending: toRef(props, 'pending')
})
layout?.add(entry)
onBeforeUnmount(() => layout?.remove(entry))

const railed = computed(() => !!layout?.rail.value)
const hidden = computed(() => railed.value && layout.active.value !== id)
</script>

<style lang="scss" scoped>
.action-panel {
  min-width: 0;
  color: var(--el-text-color-primary);

  :deep(> .el-card__body) {
    padding: 12px 16px;
    min-width: 0;
  }

  :deep(> .el-card__header) {
    padding: 10px 16px;
  }
}

// The open panel sits above the record. A long relation list scrolls inside it,
// so the record still starts within reach below.
.action-panel.is-railed {
  max-height: 60vh;
  margin: 0 0 10px !important;
  overflow: auto;
  overscroll-behavior: contain;
}

.panel-title {
  .svg-icon {
    flex: none;
    width: 16px;
    height: 16px;
    color: var(--el-text-color-regular);
  }

  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 500;
  overflow-wrap: anywhere;
}

.panel-count,
.panel-pending {
  flex: none;
  font-size: 12px;
  font-weight: 500;
  line-height: 18px;
  font-variant-numeric: tabular-nums;
}

.panel-count {
  background: var(--el-fill-color);
  color: var(--el-text-color-regular);
  min-width: 18px;
  padding: 0 4px;
  text-align: center;
  border-radius: 5px;
}

.panel-pending {
  color: var(--el-color-primary);
}

.action-panel :deep(.relation-editor) {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: start;
  gap: 8px;

  .el-select,
  .el-select__wrapper {
    min-width: 0;
  }

  // The select and the Add button share one row, so both stay 28px tall. The selection row
  // already fills 28px, so the wrapper drops its block padding, and the selected tags use
  // 20px instead of the global 24px so they keep 4px of air inside the box.
  .el-select__wrapper,
  > .el-button {
    min-height: 28px;
  }

  .el-select__wrapper {
    padding-block: 0;
  }

  .el-select__selection .el-tag.el-tag--small {
    min-height: 20px;
    height: 20px;
    padding: 0 6px;
    line-height: 18px;
  }
}

// Between the rail and side widths, member and authorization tabs keep the table full
// width below editors laid out as single rows.
.relation-layout:not(.is-narrow):not(.is-side) .relation-layout__tools .action-panel {
  display: grid;
  grid-template-columns: fit-content(36%) minmax(0, 1fr);
  align-items: start;

  :deep(> .el-card__header) {
    padding: 12px 0 12px 16px;
    min-height: 56px;
    display: flex;
    align-items: center;
    border-bottom: 0;
  }
}
</style>
