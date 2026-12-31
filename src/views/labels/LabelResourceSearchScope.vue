<template>
  <el-dropdown
    ref="dropdown"
    trigger="click"
    placement="bottom-end"
    popper-class="action-dropdown"
    :show-arrow="false"
    :disabled="disabled"
    @visible-change="open = $event"
    @command="side = $event"
  >
    <button
      v-button-tooltip="!open && hint"
      class="resource-search-scope"
      :class="{ 'is-filtered': side !== 'all' }"
      :disabled="disabled"
      :aria-label="hint"
      type="button"
      @click.stop
      @pointerdown.stop
      @keydown.esc="closeMenu"
    >
      <svg-icon icon-class="nav-sliders" />
    </button>
    <template #dropdown>
      <el-dropdown-menu class="resource-search-scope-menu">
        <li class="resource-search-scope-menu__title" role="presentation">
          {{ $t('LabelResourceSearchScope') }}
        </li>
        <el-dropdown-item
          v-for="(label, value) in options"
          :key="value"
          :command="value"
          role="menuitemradio"
          :aria-checked="value === side"
        >
          {{ label }}
          <svg-icon v-if="value === side" icon-class="tree-check" />
        </el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

defineProps({ disabled: Boolean })
const side = defineModel({ type: String, required: true })
const { t } = useI18n()
const dropdown = ref(null)
const open = ref(false)
const options = computed(() => ({
  all: t('All'),
  selected: t('LabelResourceSearchSelected'),
  available: t('LabelResourceSearchUnselected')
}))
const hint = computed(() => t('LabelResourceSearchScope') + ' · ' + options.value[side.value])

function closeMenu(event) {
  // During the opening transition the trigger can still have focus.
  if (!open.value) return
  event.stopPropagation()
  dropdown.value?.handleClose()
}
</script>

<style lang="scss" scoped>
@use '@/styles/mixin';
@use '@/styles/dropdown-menu' as menu;

.resource-search-scope {
  @include mixin.search-input-action($hover-bg: transparent);
  margin-inline-end: -4px;
  font-size: 15px;

  &:hover,
  &[aria-expanded='true'],
  &.is-filtered {
    color: var(--el-color-primary);
  }
}

.resource-search-scope-menu {
  min-width: 128px;
  --el-dropdown-menuItem-hover-color: var(--el-text-color-regular);

  &__title {
    @include menu.heading(12px);
    color: var(--el-text-color-secondary);
  }
  .svg-icon {
    margin-inline-start: auto;
    font-size: 14px;
  }
}
</style>
