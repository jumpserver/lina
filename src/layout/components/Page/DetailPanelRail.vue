<template>
  <div class="detail-panel-rail" :class="{ 'is-icon-only': !verticalLabels }">
    <el-tooltip
      v-for="panel in panels"
      :key="panel.id"
      :content="$t(panel.title)"
      :disabled="verticalLabels || $hideButtonTooltips"
      :show-after="200"
      placement="left"
    >
      <button
        type="button"
        class="detail-panel-rail__toggle"
        :aria-controls="panel.id"
        :aria-expanded="active === panel.id"
        :aria-label="$t(panel.title)"
        @click="$emit('toggle', panel.id)"
      >
        <svg-icon :icon-class="panel.icon" aria-hidden="true" />
        <span v-if="verticalLabels" class="detail-panel-rail__label" aria-hidden="true">
          {{ $t(panel.title) }}
        </span>
        <span v-if="panel.pending" class="detail-panel-rail__pending">+{{ panel.pending }}</span>
      </button>
    </el-tooltip>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { hasVerticalRailLabels } from './railLabels'

const { locale } = useI18n()
const verticalLabels = computed(() => hasVerticalRailLabels(locale.value))

defineProps({
  panels: { type: Array, required: true },
  active: { type: String, default: null }
})
defineEmits(['toggle'])
</script>

<style lang="scss" scoped>
// TwoCol places the rail at the right edge, beside both the open panel and the record.
.detail-panel-rail {
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  flex-direction: column;
  width: 34px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
  border-radius: 5px;
}

.detail-panel-rail__toggle {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 10px 0;
  box-sizing: border-box;
  color: var(--el-text-color-regular);
  background: transparent;
  border: 0;
  border-radius: 4px;
  font: inherit;
  cursor: pointer;

  & + & {
    border-top: 1px solid var(--el-border-color-lighter);
  }

  .svg-icon {
    flex: none;
    width: 16px;
    height: 16px;
  }

  &:hover,
  &[aria-expanded='true'] {
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
  }

  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: -2px;
  }
}

// Icon-only toggles are square, so the rail reads as a toolbar rather than a column of tabs.
.detail-panel-rail.is-icon-only .detail-panel-rail__toggle {
  padding: 8px 0;
}

.detail-panel-rail__label {
  writing-mode: vertical-rl;
  max-height: 100px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  line-height: 1;
}

.detail-panel-rail__pending {
  position: absolute;
  top: -5px;
  right: 1px;
  padding: 0 3px;
  color: var(--el-color-white);
  background: var(--el-color-primary);
  font: 10px/14px system-ui;
  border-radius: 7px;
}
</style>
