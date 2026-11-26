<template>
  <el-form v-bind="$attrs" ref="elForm" :model="value" class="el-form-renderer" @submit.prevent>
    <div
      v-for="column in layoutColumns"
      :key="column.id"
      class="auth-settings-column"
      :class="`auth-settings-column--${column.id}`"
    >
      <template v-for="block in column.blocks" :key="block.id">
        <slot v-if="block.group" :name="`section:${block.group.id}`" />
        <render-form-section :group="block.group">
          <template v-if="block.group" #header>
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
        </render-form-section>
      </template>
    </div>
    <slot />
  </el-form>
</template>

<script>
import ElFormRenderer from '@/components/Form/DataForm/components/el-form-renderer'

export default {
  name: 'SecurityAuthFormRenderer',
  extends: ElFormRenderer,
  setup: ElFormRenderer.setup,
  computed: {
    layoutColumns() {
      // Keep one form model while the general and MFA cards stack independently.
      return [
        { id: 'general', blocks: this.renderBlocks.slice(0, 3) },
        { id: 'mfa', blocks: this.renderBlocks.slice(3) }
      ]
    }
  }
}
</script>
