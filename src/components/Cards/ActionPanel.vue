<template>
  <IBox :title="title" class="action-panel" :class="{ 'is-open': opened }">
    <template #header>
      <div class="panel-title">
        <span>{{ $t(title) }}</span>
        <span v-if="count != null" class="panel-count">{{ count }}</span>
      </div>
      <button type="button" class="panel-toggle" :aria-expanded="opened" @click="opened = !opened">
        <span>{{ $t(title) }}</span>
        <span v-if="count != null" class="panel-count">{{ count }}</span>
        <el-icon aria-hidden="true"><ArrowDown /></el-icon>
      </button>
    </template>
    <slot />
  </IBox>
</template>

<script setup>
import { ref } from 'vue'
import IBox from '@/components/Common/IBox/index.vue'

defineProps({
  title: { type: String, required: true },
  count: { type: Number, default: null }
})
const opened = ref(false)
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

.panel-title,
.panel-toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 500;
  overflow-wrap: anywhere;
}

.panel-count {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  font-weight: 400;
}

.panel-toggle {
  display: none;
  width: 100%;
  padding: 0 16px;
  min-height: 40px;
  text-align: start;
  border: 0;
  color: inherit;
  background: transparent;
  cursor: pointer;

  .el-icon {
    margin-inline-start: auto;
  }

  &[aria-expanded='true'] .el-icon {
    transform: rotate(180deg);
  }

  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: -2px;
  }
}

// Compact drawers keep the controls near the top without hiding the record below them.
// Only hide the body visually so pending selections and component refs survive resizing.
@container detail-columns (width < 760px) {
  .action-panel {
    :deep(> .el-card__header) {
      padding: 0;
    }

    .panel-title {
      display: none;
    }

    .panel-toggle {
      display: flex;
    }

    &:not(.is-open) {
      :deep(> .el-card__header) {
        border-bottom: 0;
      }
      :deep(> .el-card__body) {
        display: none;
      }
    }
  }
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

  .el-select__wrapper,
  > .el-button {
    min-height: 32px;
  }
}

// On member and authorization tabs, keep the table full width below the editors.
@container relation-layout (min-width: 480px) {
  .action-panel {
    display: grid;
    grid-template-columns: fit-content(30%) minmax(0, 1fr);
    align-items: start;

    :deep(> .el-card__header) {
      padding: 12px 0 12px 16px;
      min-height: 56px;
      display: flex;
      align-items: center;
      border-bottom: 0;
    }
  }
}
</style>
