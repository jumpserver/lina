<template>
  <LoadingSkeleton class="table-skeleton" :class="{ 'has-header': preview, 'is-empty': !rows }">
    <div
      ref="grid"
      class="table-skeleton__grid"
      :style="selectionWidth ? { '--selection-track': selectionWidth + 'px' } : undefined"
      aria-hidden="true"
    >
      <div v-if="preview" class="table-skeleton__row is-header">
        <div
          v-for="(col, index) in fallback"
          :key="index"
          class="table-skeleton__cell"
          :class="col.kind"
        >
          <span class="skeleton-block" />
        </div>
      </div>
      <div v-for="row in visibleRows" :key="row" class="table-skeleton__row">
        <div
          v-for="(col, index) in columns || fallback"
          :key="index"
          class="table-skeleton__cell"
          :class="col.kind"
          :style="col.style"
        >
          <span
            class="skeleton-block"
            :style="{
              width:
                !col.kind || col.kind === 'labels'
                  ? widths[(row + index * 2) % widths.length]
                  : undefined
            }"
          />
          <span v-if="col.kind === 'actions'" class="skeleton-block" />
        </div>
      </div>
    </div>
  </LoadingSkeleton>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef } from 'vue'
import LoadingSkeleton from '@/components/Common/LoadingSkeleton'

const props = defineProps({
  preview: Boolean,
  selectionWidth: { type: Number, default: 0 },
  rows: { type: Number, default: 5 }
})
const widths = ['60%', '79%', '48%', '70%', '56%', '85%', '64%']
const columnShapes = new Map([
  ['actions', 'actions'],
  ['labels', 'labels'],
  ['is_active', 'status'],
  ['is_valid', 'status'],
  ['is_enabled', 'status']
])
const fields = [{}, {}, {}, {}, { kind: 'actions' }]
const fallback = computed(() =>
  props.selectionWidth ? [{ kind: 'selection' }, ...fields] : fields
)
const grid = useTemplateRef('grid')
const columns = shallowRef()
const rowCapacity = shallowRef(props.rows ? 5 : 1)
const visibleRows = computed(() =>
  props.rows ? Math.min(props.rows, rowCapacity.value) : rowCapacity.value
)
let body
let observer

// Read the visible header, including pinned columns and horizontal scrolling.
// No fake records enter the selection, tree or cell formatter pipelines.
function alignColumns() {
  if (!grid.value) return
  // The overlay has a fixed viewport. Its grid grows with the number of rows.
  const rowHeight = grid.value.firstElementChild?.offsetHeight
  if (rowHeight) {
    const capacity = grid.value.parentElement.clientHeight / rowHeight
    // Fit whole rows in the existing empty state without changing its height.
    rowCapacity.value = props.rows
      ? Math.max(5, Math.ceil(capacity))
      : Math.max(1, Math.floor(capacity))
  }
  const bounds = grid.value.getBoundingClientRect()
  const cells = body.querySelectorAll('.el-table__header th, .el-table__body-header th')
  const visible = []
  for (const cell of cells) {
    const { left, right, width } = cell.getBoundingClientRect()
    if (!width || right <= bounds.left || left >= bounds.right) continue
    const field = cell.querySelector('[data-column-prop]')?.dataset.columnProp
    const kind = cell.classList.contains('el-table-column--selection')
      ? 'selection'
      : columnShapes.get(field)
    const fixed = cell.matches('.el-table-fixed-column--left, .el-table-fixed-column--right')
    visible.push({
      kind,
      style: {
        position: 'absolute',
        left: left - bounds.left + 'px',
        width: width + 'px',
        zIndex: fixed ? 1 : 0
      }
    })
  }
  columns.value = visible.length ? visible : undefined
}

onMounted(() => {
  if (props.preview) return
  body = grid.value.closest('.el-data-table__body')
  if (!body) return
  alignColumns()
  body.addEventListener('scroll', alignColumns, true)
  if (typeof ResizeObserver === 'undefined') return
  observer = new ResizeObserver(alignColumns)
  observer.observe(body)
  body.querySelectorAll('th').forEach((cell) => observer.observe(cell))
})
onBeforeUnmount(() => {
  body?.removeEventListener('scroll', alignColumns, true)
  observer?.disconnect()
})
</script>

<style lang="scss" scoped>
.table-skeleton {
  background-color: var(--skeleton-surface);

  &.has-header {
    flex: none;
    max-height: 100%;
    border: 1px solid var(--panel-border-color, var(--el-border-color-lighter));
    border-radius: var(--list-corner-radius, 4px);
  }

  &.is-empty {
    display: grid;
    align-items: center;
  }

  &__row {
    position: relative;
    display: grid;
    grid-template-columns: var(--selection-track,) 1.4fr 1.1fr 1.2fr 1fr min(110px, 20%);
    height: var(--list-table-row-height, 40px);

    &.is-header {
      height: 39px;
    }

    &:not(:last-child) {
      border-bottom: 1px solid var(--panel-border-color, var(--el-border-color-lighter));
    }
  }

  &__cell {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    height: 100%;
    padding: 0 12px;
    overflow: hidden;
    background-color: var(--skeleton-surface);

    .skeleton-block {
      width: 65%;
      max-width: 200px;
    }
    &.selection,
    &.actions {
      justify-content: center;
      padding: 0;
      .skeleton-block {
        width: 16px;
        height: 16px;
      }
    }
    &.actions .skeleton-block {
      width: 26px;
      height: 24px;
    }
    &.labels .skeleton-block {
      max-width: 108px;
      height: 20px;
    }
    &.status .skeleton-block {
      width: 34px;
      height: 18px;
    }
  }
  .is-header .table-skeleton__cell:not(.selection) .skeleton-block {
    width: 54px;
    height: 18px;
  }
}
</style>
