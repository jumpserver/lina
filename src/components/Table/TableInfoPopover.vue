<template>
  <el-popover
    ref="popover"
    :trigger="trigger"
    :show-after="trigger === 'click' ? 0 : $tooltipShowDelay"
    :show-arrow="false"
    :persistent="false"
    placement="bottom-start"
    :fallback-placements="['bottom-end', 'top-start', 'top-end']"
    :popper-options="popperOptions"
    :popper-class="['table-info-popover', 'dropdown-panel', popperClass]"
    width="max-content"
  >
    <template #reference>
      <slot name="reference" :hide="hide" />
    </template>
    <div class="table-info-popover__body">
      <div v-if="loading" class="table-info-status" role="status" :aria-label="$t('Loading')">
        <span class="table-info-loading" aria-hidden="true" />
      </div>
      <slot v-else />
    </div>
  </el-popover>
</template>

<script setup>
import { onDeactivated, ref, watch } from 'vue'
import { filterPopperOptions } from './actionMenu'

const props = defineProps({
  trigger: { type: [String, Array], default: 'hover' },
  popperClass: { type: String, default: '' },
  loading: Boolean
})
const popover = ref(null)
const popperOptions = filterPopperOptions({ alignEdges: true, maxWidth: 320 })
const hide = () => popover.value?.hide()
onDeactivated(hide)

// The loaded list can need more room than the initial spinner.
watch(
  () => props.loading,
  () => popover.value?.popperRef?.popperInstanceRef?.update(),
  { flush: 'post' }
)
</script>

<style lang="scss">
@use '@/styles/dropdown-menu' as menu;
@use '@/components/Tree/XTree/toolbar' as treeToolbar;

.el-popover.el-popper.table-info-popover {
  @include menu.info-panel;

  .table-info-popover__body {
    min-height: 0;
    max-height: 8 * menu.$row-height;
    overflow-y: auto;
    overscroll-behavior: contain;
    overflow-wrap: anywhere;
    user-select: text;
    line-height: 20px;
  }

  ul,
  dl {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li,
  .table-info-status {
    padding: menu.$padding-y 10px;
  }

  .table-info-status {
    display: flex;
    align-items: center;
    min-height: menu.$row-height;
    box-sizing: border-box;
    color: var(--dropdown-muted-color);
  }

  .table-info-loading {
    @include treeToolbar.loading-ring;
  }

  dl {
    display: grid;
    grid-template-columns: fit-content(50%) minmax(0, 1fr);
    column-gap: 16px;
    padding-inline: 10px;
  }

  dt,
  dd {
    min-width: 0;
    margin: 0;
    padding-block: menu.$padding-y;
    font-weight: 400;
  }

  dt {
    color: var(--dropdown-muted-color);
  }
}
</style>
