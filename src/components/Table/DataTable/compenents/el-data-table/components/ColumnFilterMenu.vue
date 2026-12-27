<template>
  <el-dropdown
    v-bind="bulkActionMenuProps"
    class="column-filter-menu"
    trigger="click"
    popper-class="el-table-filter"
    max-height="min(60vh, 360px)"
    @command="select"
    @click.stop
    @mousedown.stop
  >
    <button
      type="button"
      class="el-table__column-filter-trigger"
      :class="{ 'is-filtered': selected.length }"
      :aria-label="translateElement('el.table.filterLabel', { column: column.label || '' })"
    >
      <el-icon><svg-icon icon-class="column-filter" /></el-icon>
    </button>
    <template #dropdown>
      <el-dropdown-menu class="el-table-filter__list">
        <el-dropdown-item
          v-for="option in options"
          :key="option.value == null ? 'all' : 'value:' + option.value"
          class="el-table-filter__list-item"
          :class="{ 'is-active': option.active }"
          :command="option"
          :aria-current="option.active ? 'true' : undefined"
        >
          <img v-if="option.logo" class="option-icon" :src="option.logo" alt="" />
          <svg-icon v-else class="option-icon" :icon-class="option.icon" />
          <span>{{ option.text }}</span>
        </el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<script setup>
import { computed } from 'vue'
import { useLocale } from 'element-plus'
import { bulkActionMenuProps } from '@/components/Table/actionMenu'
import { choiceIcon, choiceLogo } from '@/components/Table/TagSearch/fieldIcon'

const props = defineProps({
  column: { type: Object, required: true },
  listUrl: String,
  selected: { type: Array, default: () => [] }
})
const emit = defineEmits(['change'])
const { t: translateElement } = useLocale()

const options = computed(() => {
  const field = { value: props.column.prop, type: 'choice', listUrl: props.listUrl?.split('?')[0] }
  const choices = new Map(props.column.filters.map((item) => [item.value, item]))
  return [
    {
      text: translateElement('el.table.clearFilter'),
      icon: 'nav-grid',
      active: !props.selected.length
    },
    ...Array.from(choices.values(), ({ text, value }) => ({
      text,
      value,
      icon: choiceIcon(field, value),
      logo: choiceLogo(field, value),
      active: props.selected.includes(value)
    }))
  ]
})

function select({ value }) {
  // Both false and zero are valid choices.
  emit('change', value == null ? [] : [value])
}
</script>
