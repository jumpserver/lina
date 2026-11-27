<template>
  <el-form
    v-bind="$attrs"
    ref="elForm"
    :model="value"
    class="el-form-renderer settings-form-grid"
    :style="{ '--settings-column-count': effectiveColumnCount }"
    @submit.prevent
  >
    <div v-for="column in layoutColumns" :key="column.id" class="settings-column">
      <template v-for="block in column.blocks" :key="block.id">
        <slot v-if="block.group" :name="`section:${block.group.id}`" />
        <component
          :is="block.group ? 'SettingsCard' : 'div'"
          v-bind="cardProps(block.group)"
          :class="{ 'settings-field-block': !block.group }"
        >
          <template v-if="block.group && $slots[`id:${block.group.id}`]" #header>
            <slot :name="`id:${block.group.id}`" />
          </template>
          <template v-for="item in block.items" :key="item.id">
            <slot v-if="!isHidden(item) && item.id !== block.group?.id" :name="`id:${item.id}`" />
            <component
              :is="item.type === GROUP ? 'render-form-group' : 'render-form-item'"
              :collapsed="collapsedFields.includes(item.id)"
              :data="item"
              :server-errors="serverErrors"
              :disabled="disabled || item.disabled"
              :item-value="value[item.id]"
              :options="options[item.id]"
              :readonly="readonly || item.readonly"
              :value="value"
              @update-value="updateValue"
            />
            <slot v-if="!isHidden(item)" :name="`$id:${item.id}`" />
          </template>
        </component>
      </template>
    </div>
    <slot />
  </el-form>
</template>

<script>
import ElFormRenderer from '@/components/Form/DataForm/components/el-form-renderer'
import SettingsCard from './SettingsCard.vue'

const RenderFormItem = ElFormRenderer.components.RenderFormItem

export default {
  name: 'SettingsFormRenderer',
  extends: ElFormRenderer,
  components: {
    SettingsCard,
    RenderFormItem: {
      ...RenderFormItem,
      name: 'SettingsFormItem',
      computed: {
        ...RenderFormItem.computed,
        helpText() {
          const help = this.data.helpText
          const text = typeof help === 'function' ? help(this.itemValue, this.value) : help
          return typeof text === 'string' ? text : ''
        }
      },
      methods: {
        ...RenderFormItem.methods,
        triggerValidate(id) {
          if (!this.data.rules?.length || this.isBlurTrigger) return
          this.$nextTick(() => {
            // Invalid drafts are expected while typing. The callback keeps the
            // field error visible without producing an unhandled rejection.
            this.formRendererContext?.getElForm?.()?.validateField(id, () => {})
          })
        }
      }
    }
  },
  setup: ElFormRenderer.setup,
  props: {
    columnCount: { type: Number, default: 1 }
  },
  computed: {
    effectiveColumnCount() {
      return this.columnCount === 2 ? 2 : 1
    },
    layoutColumns() {
      const columns = Array.from({ length: this.effectiveColumnCount }, (_, id) => ({
        id,
        blocks: []
      }))
      // Columns change presentation only; every field remains in the same model.
      for (const block of this.renderBlocks) {
        const index = this.effectiveColumnCount === 2 && block.group?.column === 1 ? 1 : 0
        columns[index].blocks.push(block)
      }
      return columns
    }
  },
  methods: {
    cardProps(group) {
      if (!group) return {}
      return {
        title: group.title ? this.$t(group.title) : '',
        description: group.description ? this.$t(group.description) : '',
        compact: !!group.compact,
        hidden: !!group.hidden,
        collapsed: !!group.collapsed
      }
    }
  }
}
</script>

<style scoped>
.settings-form-grid.el-form-renderer.el-form {
  display: grid;
  grid-template-columns: repeat(var(--settings-column-count), minmax(0, 1fr));
  align-items: start;
  gap: 20px;
  padding: 0;
  margin: 0;
}

.settings-column {
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-width: 0;
}

.settings-field-block {
  display: contents;
}

@container settings-form (max-width: 960px) {
  .settings-form-grid.el-form-renderer.el-form {
    grid-template-columns: minmax(0, 1fr);
  }
}

@container settings-form (max-width: 440px) {
  .settings-form-grid.el-form-renderer.el-form,
  .settings-column {
    gap: 16px;
  }
}
</style>
