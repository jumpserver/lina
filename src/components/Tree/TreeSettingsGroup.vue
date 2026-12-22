<template>
  <li class="x-tree-tools__divider" role="separator" />
  <el-tooltip
    v-if="enabled !== undefined"
    v-bind="tooltipProps"
    :content="toggleHint"
    :disabled="$hideButtonTooltips || !toggleHint"
  >
    <li class="x-tree-settings__toggle" @click.stop>
      <el-switch
        :aria-label="title"
        :inactive-text="title"
        :model-value="enabled"
        size="small"
        @change="$emit('update:enabled', $event)"
        @keydown.enter.stop
        @keydown.space.stop
      >
        <template v-if="toggleIcon" #inactive>
          <span class="x-tree-tools__icon" aria-hidden="true">
            <svg-icon :icon-class="toggleIcon" />
          </span>
          <span>{{ title }}</span>
        </template>
      </el-switch>
    </li>
  </el-tooltip>
  <li v-else class="x-tree-settings__title">{{ title }}</li>
  <li v-if="enabled !== false && options.length" class="x-tree-settings__radio-list">
    <el-radio-group
      :model-value="modelValue"
      :aria-label="ariaLabel || title"
      @change="$emit('change', $event)"
    >
      <el-tooltip
        v-for="option in options"
        :key="option.value"
        v-bind="tooltipProps"
        :disabled="$hideButtonTooltips || !option.help"
      >
        <template #content>
          <div>{{ option.help }}</div>
          <div v-if="listHint">{{ listHint }}</div>
        </template>
        <el-radio class="x-tree-settings__radio" :value="option.value">
          <span class="x-tree-tools__icon"><svg-icon :icon-class="option.icon" /></span>
          <span>{{ option.label }}</span>
          <svg-icon class="x-tree-tools__check" icon-class="tree-check" />
        </el-radio>
      </el-tooltip>
    </el-radio-group>
  </li>
</template>

<script setup>
defineProps({
  title: { type: String, required: true },
  enabled: { type: Boolean, default: undefined },
  toggleIcon: { type: String, default: '' },
  toggleHint: { type: String, default: '' },
  ariaLabel: { type: String, default: '' },
  modelValue: String,
  options: { type: Array, default: () => [] },
  listHint: { type: String, default: '' }
})
defineEmits(['change', 'update:enabled'])

const tooltipProps = {
  persistent: false,
  showAfter: 400,
  triggerKeys: [],
  showArrow: false,
  offset: 12,
  popperClass: 'x-tree-scope-tip',
  placement: 'right'
}
</script>
