<template>
  <el-dropdown
    ref="dropdown"
    v-if="loading || items.length"
    v-bind="bulkActionMenuProps"
    :persistent="false"
    trigger="click"
    popper-class="action-dropdown table-bulk-action-dropdown"
    :disabled="loading || disabled"
    @command="$emit('choose', $event)"
  >
    <el-button
      :loading="loading"
      :disabled="disabled"
      @keydown.esc="closeMenuOnEscape($event, dropdown)"
    >
      {{ selected ? $t('RiskBatch.ChangeAction') : $t('RiskBatch.AccountActions') }}
      <SidebarChevron class="chevron" />
    </el-button>
    <template #dropdown>
      <el-dropdown-menu>
        <el-dropdown-item
          v-for="item in items"
          :key="item.name"
          :class="item.class"
          :divided="item.divided"
          :command="item.name"
        >
          <div class="dropdown-item__content">
            <span class="pre-icon"><svg-icon :icon-class="item.icon" /></span>
            <span class="dropdown-item__label">{{ item.label }}</span>
            <span class="account-count">{{ $t('RiskBatch.Accounts', { count: item.count }) }}</span>
          </div>
        </el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<script setup>
import { computed, ref } from 'vue'
import SidebarChevron from '@/layout/components/NavLeft/SidebarChevron.vue'
import {
  bulkActionMenuProps,
  closeMenuOnEscape,
  prepareActionMenu
} from '@/components/Table/actionMenu'
import { accountActions, groupRisks } from './batchPlan'

const props = defineProps({
  rows: { type: Array, required: true },
  plan: { type: Map, required: true },
  disabled: Boolean,
  loading: Boolean,
  selected: String
})
defineEmits(['choose'])
const dropdown = ref(null)
const items = computed(() =>
  prepareActionMenu(
    accountActions
      .map((item) => ({
        ...item,
        count: groupRisks(props.rows, props.plan, item.name).length
      }))
      .filter((item) => item.count)
  )
)
</script>

<style scoped>
.chevron {
  width: 9px;
  height: 9px;
  margin-inline-start: 6px;
  opacity: 0.62;
  transform: rotate(-90deg);
}
@media (hover: hover) {
  .el-button:enabled:not(.is-loading):hover .chevron {
    opacity: 1;
    color: #000;
  }
  html.dark .el-button:enabled:not(.is-loading):hover .chevron {
    color: #fff;
  }
}
.dropdown-item__content {
  min-width: 208px;
}
.account-count {
  margin-inline-start: auto;
  padding-inline-start: 12px;
  font-size: 12px;
  white-space: nowrap;
}
</style>
