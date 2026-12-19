<template>
  <div v-if="relations" class="relation-layout">
    <div class="relation-layout__tools"><slot name="right" /></div>
    <slot />
  </div>
  <el-row
    v-else
    :gutter="gutter"
    :class="{
      'detail-columns': $slots.right,
      'detail-columns--standard': left === 14 && right === 10
    }"
  >
    <template v-if="$slots.right">
      <!-- 默认插槽内容 -->
      <el-col class="detail-columns__main" :md="left" :sm="24">
        <slot />
      </el-col>
      <!-- 右侧插槽 -->
      <el-col class="detail-columns__side" :md="right" :sm="24">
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
export default {
  name: 'TwoCol',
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
.detail-columns {
  container: detail-columns / inline-size;
}

.detail-columns__main,
.detail-columns__side {
  min-width: 0;
}

.detail-columns__side:empty {
  display: none;
}

// Keep the reading column useful even if a wide desktop has a narrow drawer.
@container detail-columns (min-width: 760px) {
  .detail-columns--standard .detail-columns__main,
  .detail-columns__main:has(+ .detail-columns__side:empty) {
    flex: 1 1 0;
    max-width: 100%;
  }

  .detail-columns--standard .detail-columns__side {
    flex: 0 0 clamp(300px, 33%, 380px);
    max-width: none;
  }
}

@container detail-columns (width < 760px) {
  .detail-columns__main,
  .detail-columns__side {
    flex: 0 0 100%;
    max-width: 100%;
  }

  .detail-columns__side:has(.action-panel) {
    order: -1;
  }
}

.relation-layout {
  container: relation-layout / inline-size;
  min-width: 0;
}

.relation-layout__tools {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr));
  align-items: start;
  gap: 10px;

  &:not(:empty) {
    margin-bottom: 12px;
  }
}
</style>
