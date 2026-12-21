<template>
  <div
    v-if="relations"
    ref="container"
    class="relation-layout"
    :class="{ 'is-narrow': narrow, 'is-rail': rail, 'is-side': side }"
  >
    <div class="relation-layout__tools">
      <DetailPanelRail v-if="rail" :active="active" :panels="tabs" @toggle="toggle" />
      <slot name="right" />
    </div>
    <div class="relation-layout__main">
      <slot />
    </div>
  </div>
  <el-row
    v-else
    ref="container"
    :gutter="$slots.right ? 0 : gutter"
    :class="{
      'detail-columns': $slots.right,
      'is-narrow': narrow && $slots.right,
      'is-rail': rail && $slots.right,
      'detail-columns--standard': left === 14 && right === 10,
      'detail-columns--single': !$slots.right && single === 24
    }"
  >
    <template v-if="$slots.right">
      <!-- 默认插槽内容 -->
      <el-col class="detail-columns__main" :span="left">
        <slot />
      </el-col>
      <!-- 右侧插槽 -->
      <el-col
        class="detail-columns__side"
        :span="right"
        :style="{ paddingLeft: narrow ? 0 : gutter + 'px' }"
      >
        <DetailPanelRail v-if="rail" :active="active" :panels="tabs" @toggle="toggle" />
        <slot name="right" />
      </el-col>
    </template>
    <template v-else>
      <!-- 默认插槽内容，全宽 -->
      <el-col :md="single" :offset="(24 - single) / 2" :sm="24">
        <slot />
      </el-col>
    </template>
  </el-row>
</template>

<script>
import { computed, nextTick, provide, ref, shallowReactive } from 'vue'
import { useContainerWidth } from '@/composables/useContainerWidth'
import DetailPanelRail from './DetailPanelRail.vue'

// At 800px the standard layout has 500px for the record and 300px for its tools.
// Below that the tools fold into a rail.
const DETAIL_PANELS_MIN_WIDTH = 800
// Relation tables have two or three short columns. At 680px a 368px table still keeps
// its search bar and pagination on one line beside the 300px editors.
const RELATION_SIDE_MIN_WIDTH = 680

export default {
  name: 'TwoCol',
  components: { DetailPanelRail },
  setup(props) {
    const container = ref()
    const width = useContainerWidth(container)
    const narrow = computed(
      () => width.value < (props.relations ? RELATION_SIDE_MIN_WIDTH : DETAIL_PANELS_MIN_WIDTH)
    )
    const side = computed(() => props.relations && !narrow.value)
    // ActionPanels register here. Short of room, they fold into a rail on the right edge.
    // A click opens one panel above the record and pushes it down: beside it, the record
    // or table would be squeezed below a readable width.
    const panels = shallowReactive(new Set())
    const tabs = computed(() => [...panels])
    const rail = computed(() => narrow.value && panels.size > 0)
    const active = ref(null)
    const toggle = async (id) => {
      active.value = active.value === id ? null : id
      if (!active.value) return
      // The sticky rail may be clicked far down the record; bring the panel into view.
      await nextTick()
      globalThis.document?.getElementById(id)?.scrollIntoView({ block: 'nearest' })
    }
    provide('detailPanels', {
      narrow,
      rail,
      active,
      add: (entry) => panels.add(entry),
      remove(entry) {
        panels.delete(entry)
        if (active.value === entry.id) active.value = null
      }
    })
    return { container, narrow, side, tabs, rail, active, toggle }
  },
  props: {
    relations: Boolean,
    gutter: {
      type: Number,
      default: 10
    },
    left: {
      type: Number,
      default: 14
    },
    right: {
      type: Number,
      default: 10
    },
    single: {
      type: Number,
      default: 24
    }
  }
}
</script>

<style lang="scss" scoped>
.detail-columns,
.relation-layout {
  container-type: inline-size;
}

.detail-columns__main,
.detail-columns__side,
.relation-layout__main {
  min-width: 0;
}

.detail-columns__side:empty {
  display: none;
}

// A lone record, timeline or editor card reads no better past 800px. Lists keep the full width.
.detail-columns--single > .el-col:not(:has(.el-table)) {
  max-width: 800px;
}

.detail-columns__main :deep(.ibox) {
  margin-bottom: 10px;
}

// Keep the reading column useful even if a wide desktop has a narrow drawer.
.detail-columns:not(.is-narrow) {
  .detail-columns__side:not(:empty) {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  &.detail-columns--standard .detail-columns__main,
  .detail-columns__main:has(+ .detail-columns__side:empty) {
    flex: 1 1 0;
    max-width: 100%;
  }

  &.detail-columns--standard .detail-columns__side {
    flex: 0 0 clamp(300px, 33%, 380px);
    max-width: none;
  }
}

.relation-layout__tools {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr));
  align-items: start;
  min-width: 0;
  gap: 10px;

  &:not(:empty) {
    margin-bottom: 12px;
  }
}

// Relation tabs with room for both keep the table on the left and stack the editors on the right.
// In a viewport-height list the table keeps the row height and scrolls inside;
// a long editor column scrolls on its own.
.relation-layout.is-side {
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(300px, 30%, 360px);
  grid-template-rows: minmax(0, 1fr);
  column-gap: 12px;

  > .relation-layout__main {
    grid-area: 1 / 1;
    min-height: 0;
  }

  > .relation-layout__tools {
    grid-area: 1 / 2;
    grid-template-columns: minmax(0, 1fr);
    align-self: start;
    max-height: 100%;
    margin-bottom: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
}

.is-narrow {
  > .detail-columns__main,
  > .relation-layout__main {
    min-width: 0;
    max-width: 100%;
  }

  // Side content without panels stacks below the record.
  &:not(.is-rail) {
    > .detail-columns__main,
    > .detail-columns__side {
      flex: 0 0 100%;
    }

    > .detail-columns__side {
      max-width: 100%;
    }
  }
}

// The rail keeps the right edge. The open panel sits above the record or table and
// pushes it down, so both keep the full width left of the rail.
.is-rail {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  // In a viewport-height list the table row takes the remaining height and scrolls inside.
  grid-template-rows: auto minmax(0, 1fr);
  column-gap: 8px;

  > .detail-columns__main,
  > .relation-layout__main {
    grid-area: 2 / 1;
    max-width: 100%;
  }

  > .detail-columns__side,
  > .relation-layout__tools {
    display: contents;
  }

  > .detail-columns__side > :deep(*),
  > .relation-layout__tools > :deep(*) {
    grid-area: 1 / 1;
    min-width: 0;
  }

  > .detail-columns__side > .detail-panel-rail,
  > .relation-layout__tools > .detail-panel-rail {
    grid-area: 1 / 2 / 3 / 3;
    align-self: start;
  }
}
</style>
