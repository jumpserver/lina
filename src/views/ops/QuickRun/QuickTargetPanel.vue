<template>
  <section class="target-panel" :class="{ 'is-empty': empty }" :aria-label="$t('selectedAssets')">
    <header class="asset-toolbar">
      <h2>
        {{ $t('selectedAssets') }} <span class="count">{{ count }}</span>
      </h2>
      <div class="panel-picker">
        <span v-if="empty" class="empty-device" aria-hidden="true">
          <el-icon><slot name="icon" /></el-icon>
        </span>
        <slot name="picker" />
      </div>
    </header>
    <slot />
  </section>
</template>

<script>
export default {
  name: 'QuickTargetPanel',
  props: {
    empty: Boolean,
    count: { type: Number, required: true }
  }
}
</script>

<style scoped lang="scss">
.target-panel {
  flex: 1 1 0px;
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: var(--el-bg-color);
  border: 1px solid var(--panel-border-color, var(--el-border-color));
  border-radius: var(--list-corner-radius, 4px);
  overflow: auto;
}
.asset-toolbar {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 54px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  h2 {
    display: flex;
    align-items: center;
    gap: 7px;
    margin: 0;
    font-size: 15px;
    font-weight: 600;
  }
  .count {
    padding: 2px 7px;
    border-radius: 10px;
    background: var(--el-fill-color-light);
    color: var(--el-text-color-secondary);
    font-size: 12px;
    line-height: 14px;
  }
}
.panel-picker {
  min-width: 0;
  max-width: 100%;
}
.is-empty {
  .asset-toolbar {
    display: contents;
  }
  h2 {
    min-height: 54px;
    padding: 16px;
    border-bottom: 1px solid var(--el-border-color-lighter);
    margin-bottom: auto;
  }
  &::after {
    content: '';
    margin-top: auto;
  }
  .panel-picker {
    display: grid;
    justify-items: center;
    gap: 16px;
    padding: 16px 0;
  }
  .empty-device {
    display: grid;
    place-items: center;
    width: 52px;
    height: 52px;
    border-radius: 14px;
    font-size: 26px;
    color: var(--el-color-primary);
    background: color-mix(in srgb, var(--el-color-primary) 10%, var(--el-bg-color));
  }
}
@media (max-width: 767px) {
  .target-panel {
    flex: none;
    max-height: 350px;
    &.is-empty {
      min-height: 210px;
    }
  }
}
</style>
